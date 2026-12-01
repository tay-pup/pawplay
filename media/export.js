// Pawplay exporter: renders a tape frame by frame into WebM / MP4 video or a GIF.
import { Renderer } from './render.js';
import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.js';

export const RESOLUTIONS = { 480: [854, 480], 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440] };

const VIDEO_CODECS = {
  webm: [['vp09.00.40.08', 'V_VP9'], ['vp09.00.10.08', 'V_VP9'], ['vp8', 'V_VP8']],
  mp4: [['avc1.640033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e01f', 'avc']]
};

function bitrate(h, fps) { return ({ 480: 3e6, 720: 6e6, 1080: 10e6, 1440: 18e6 })[h] * (fps > 30 ? 1.5 : 1); }

export async function supportedFormats() {
  const out = { webm: false, mp4: false, gif: true, realtimeWebm: typeof MediaRecorder !== 'undefined' };
  if (typeof VideoEncoder === 'undefined') { out.webm = out.realtimeWebm; return out; }
  for (const fmt of ['webm', 'mp4']) {
    for (const [codec] of VIDEO_CODECS[fmt]) {
      try {
        const r = await VideoEncoder.isConfigSupported({ codec, width: 1280, height: 720, bitrate: 6e6, framerate: 30 });
        if (r.supported) { out[fmt] = true; break; }
      } catch (_) { /* try next */ }
    }
  }
  if (!out.webm && out.realtimeWebm) out.webm = true;
  return out;
}

// frame schedule shared by all formats
function schedule(range, speed, fps, startHold, endHold) {
  const [tin, tout] = range;
  const span = Math.max(0, tout - tin) / speed;
  const total = startHold + span + endHold;
  const frames = Math.max(1, Math.ceil(total / 1000 * fps));
  const timeAt = (k) => tin + Math.min(span, Math.max(0, k * 1000 / fps - startHold)) * speed;
  return { frames, timeAt, seconds: total / 1000 };
}

export function estimate(range, speed, fps) {
  return schedule(range, speed, fps, 600, 2000);
}

export async function exportTape({ model, theme, view, format, height, fps, speed, range, onProgress, cancelled }) {
  const [W, H] = RESOLUTIONS[height] || RESOLUTIONS[1080];
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: format === 'gif' });
  const renderer = new Renderer();
  const gifFps = Math.min(fps, 50);
  const plan = schedule(range, speed, format === 'gif' ? gifFps : fps, 600, 2000);
  const drawAt = (k, f) => {
    const t = plan.timeAt(k);
    model.seek(t);
    renderer.draw(ctx, W, H, model, theme, Object.assign({}, view, format === 'gif' ? { blink: false } : {}), 1 / f, k * 1000 / f);
  };
  model.seek(range[0] - 1);
  model.seek(range[0]);

  if (format === 'gif') return exportGif({ ctx, W, H, plan, drawAt, fps: gifFps, onProgress, cancelled, model, range });
  if (typeof VideoEncoder !== 'undefined') {
    const r = await exportWebCodecs({ canvas, W, H, plan, drawAt, fps, format, onProgress, cancelled });
    if (r) return r;
  }
  if (format === 'webm') return exportRealtime({ canvas, plan, drawAt, fps, onProgress, cancelled });
  throw new Error('This video format is not supported here. Try WebM or GIF.');
}

async function exportWebCodecs({ canvas, W, H, plan, drawAt, fps, format, onProgress, cancelled }) {
  let chosen = null;
  for (const [codec, muxCodec] of VIDEO_CODECS[format]) {
    try {
      const cfg = { codec, width: W, height: H, bitrate: bitrate(H, fps), framerate: fps };
      if ((await VideoEncoder.isConfigSupported(cfg)).supported) { chosen = { cfg, muxCodec }; break; }
    } catch (_) { /* next */ }
  }
  if (!chosen) return null;
  const lib = format === 'mp4' ? await import('./vendor/mp4-muxer.js') : await import('./vendor/webm-muxer.js');
  const target = new lib.ArrayBufferTarget();
  const muxer = format === 'mp4'
    ? new lib.Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory' })
    : new lib.Muxer({ target, video: { codec: chosen.muxCodec, width: W, height: H, frameRate: fps } });
  let failure = null;
  const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failure = e; } });
  encoder.configure(chosen.cfg);
  const usPerFrame = 1e6 / fps;
  for (let k = 0; k < plan.frames; k++) {
    if (cancelled()) { try { encoder.close(); } catch (_) {} throw new Error('cancelled'); }
    if (failure) throw failure;
    drawAt(k, fps);
    const vf = new VideoFrame(canvas, { timestamp: Math.round(k * usPerFrame), duration: Math.round(usPerFrame) });
    encoder.encode(vf, { keyFrame: k % (fps * 2) === 0 });
    vf.close();
    while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1));
    if (k % 10 === 0) { onProgress(k / plan.frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  muxer.finalize();
  onProgress(1);
  return { bytes: new Uint8Array(target.buffer), ext: format, mime: format === 'mp4' ? 'video/mp4' : 'video/webm' };
}

async function exportRealtime({ canvas, plan, drawAt, fps, onProgress, cancelled }) {
  // fallback: records in real time (slower) when WebCodecs isn't available
  const stream = canvas.captureStream(fps);
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
  const parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(1000);
  const t0 = performance.now();
  for (let k = 0; k < plan.frames; k++) {
    if (cancelled()) { rec.stop(); throw new Error('cancelled'); }
    drawAt(k, fps);
    const due = t0 + (k + 1) * 1000 / fps;
    await new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())));
    if (k % 10 === 0) onProgress(k / plan.frames);
  }
  rec.stop();
  await done;
  const buf = await new Blob(parts, { type: 'video/webm' }).arrayBuffer();
  onProgress(1);
  return { bytes: new Uint8Array(buf), ext: 'webm', mime: 'video/webm' };
}

async function exportGif({ ctx, W, H, plan, drawAt, fps, onProgress, cancelled, model, range }) {
  // one palette for the whole GIF, taken from the finished code (it has every colour in use)
  model.seek(range[1]);
  drawAt(plan.frames - 1, fps);
  const palette = quantize(ctx.getImageData(0, 0, W, H).data, 256, { format: 'rgb444' });
  model.seek(range[0] - 1);
  model.seek(range[0]);
  const gif = GIFEncoder();
  let pending = null, pendingDelay = 0, lastSig = null, first = true;
  const flush = () => {
    if (!pending) return;
    gif.writeFrame(pending, W, H, first ? { palette, delay: pendingDelay } : { delay: pendingDelay });
    first = false; pending = null; pendingDelay = 0;
  };
  const frameMs = 1000 / fps;
  for (let k = 0; k < plan.frames; k++) {
    if (cancelled()) throw new Error('cancelled');
    drawAt(k, fps);
    const sig = model.versions.join(',') + '|' + model.active + '|' + model.sel.join(',') + '|' + scrollSig(ctx, W, H);
    if (sig === lastSig && pending) { pendingDelay += frameMs; }
    else {
      flush();
      pending = applyPalette(ctx.getImageData(0, 0, W, H).data, palette, 'rgb444');
      pendingDelay = frameMs;
      lastSig = sig;
    }
    if (k % 5 === 0) { onProgress(k / plan.frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  flush();
  gif.finish();
  onProgress(1);
  return { bytes: gif.bytes(), ext: 'gif', mime: 'image/gif' };
}

// cheap fingerprint of a few pixel rows so smooth scrolling still produces new frames
function scrollSig(ctx, W, H) {
  const d = ctx.getImageData(Math.floor(W * 0.3), Math.floor(H * 0.5), 1, Math.floor(H * 0.3)).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
  return h;
}
