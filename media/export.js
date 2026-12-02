// Pawplay exporter: renders a tape frame by frame into WebM / MP4 video or a GIF.
import { Renderer } from './render.js';
import { drawIntro, drawOutro } from './cards.js';
import { prepareSound, remuxWithSound } from './audio.js';
import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.js';

// keyed by the short side; 'tall' swaps width and height for 9:16 video
export const RESOLUTIONS = { 480: [854, 480], 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440] };
export function frameSize(res, aspect) {
  const [w, h] = RESOLUTIONS[res] || RESOLUTIONS[1080];
  return aspect === 'tall' ? [h, w] : [w, h];
}

const VIDEO_CODECS = {
  webm: [['vp09.00.40.08', 'V_VP9'], ['vp09.00.10.08', 'V_VP9'], ['vp8', 'V_VP8']],
  mp4: [['avc1.640033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e01f', 'avc']]
};

function bitrate(W, H, fps) { return Math.round(Math.max(2.5e6, (W * H) / (1920 * 1080) * 10e6) * (fps > 30 ? 1.5 : 1)); }

export async function supportedFormats() {
  // mp4 is always available: hardware/browser H.264 when present, otherwise Pawplay's bundled encoder
  const out = { webm: false, mp4: true, mp4Fast: false, gif: true, realtimeWebm: typeof MediaRecorder !== 'undefined' };
  if (typeof VideoEncoder === 'undefined') { out.webm = out.realtimeWebm; return out; }
  for (const fmt of ['webm', 'mp4']) {
    for (const [codec] of VIDEO_CODECS[fmt]) {
      try {
        const r = await VideoEncoder.isConfigSupported({ codec, width: 1280, height: 720, bitrate: 6e6, framerate: 30 });
        if (r.supported) { out[fmt === 'mp4' ? 'mp4Fast' : fmt] = true; break; }
      } catch (_) { /* try next */ }
    }
  }
  if (!out.webm && out.realtimeWebm) out.webm = true;
  return out;
}

// frame schedule shared by all formats. Everything after `slowFrom` (the live terminal)
// plays at normal speed, so program output stays readable even in a 250x video.
function schedule(range, speed, fps, startHold, endHold, slowFrom) {
  const [tin, tout] = range;
  const cut = slowFrom == null ? tout : Math.max(tin, Math.min(tout, slowFrom));
  const span1 = Math.max(0, cut - tin) / speed;
  const span2 = Math.max(0, tout - cut);
  const total = startHold + span1 + span2 + endHold;
  const frames = Math.max(1, Math.ceil(total / 1000 * fps));
  const timeAt = (k) => {
    const x = k * 1000 / fps - startHold;
    if (x <= 0) return tin;
    if (x <= span1) return tin + x * speed;
    return Math.min(tout, cut + (x - span1));
  };
  return { frames, timeAt, seconds: total / 1000 };
}

export const CARD_SECONDS = { intro: 2.4, outro: 2.8 };
const introSec = (cards) => (cards && cards.intro ? (cards.introSeconds || CARD_SECONDS.intro) : 0);
const outroSec = (cards) => (cards && cards.outro ? (cards.outroSeconds || CARD_SECONDS.outro) : 0);

// cards: { intro, outro, introSeconds, outroSeconds } (truthy intro/outro = on)
export function estimate(range, speed, fps, slowFrom, cards) {
  const plan = schedule(range, speed, fps, 600, 2000, slowFrom);
  const iN = Math.round(introSec(cards) * fps), oN = Math.round(outroSec(cards) * fps);
  const frames = plan.frames + iN + oN;
  // where things happen in the finished video (seconds), for lining up sound
  const typedUntil = slowFrom == null ? null : iN / fps + (600 + Math.max(0, slowFrom - range[0]) / speed) / 1000;
  return { frames, seconds: frames / fps, introEnd: iN / fps, outroStart: (iN + plan.frames) / fps, typedUntil };
}

export async function exportTape({ model, theme, view, format, height, aspect, fps, speed, range, onProgress, cancelled, forceSoftware, live, cards, sound }) {
  const slowFrom = live ? live.slowFrom() : null;
  const [W, H] = frameSize(height, aspect);
  const softMp4 = format === 'mp4' && (forceSoftware || !(await canEncode('mp4', W, H, fps)));
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: format === 'gif' || softMp4 });
  const renderer = new Renderer();
  const gifFps = Math.min(fps, 50);
  const plan = schedule(range, speed, format === 'gif' ? gifFps : fps, 600, 2000, slowFrom);
  const drawAt = async (k, f) => {
    const t = plan.timeAt(k);
    model.seek(t);
    const waits = [];
    const opts = Object.assign({}, view, format === 'gif' ? { blink: false } : {}, live ? { live: live.frameOpts(t, waits, { final: t >= range[1] - 1 }) } : {});
    renderer.draw(ctx, W, H, model, theme, opts, 1 / f, k * 1000 / f);
    if (waits.length) {
      // the live browser view renders asynchronously: wait for this frame's page, then redraw without moving the camera
      const before = live.browser.img;
      await Promise.all(waits);
      if (live.browser.img !== before) renderer.draw(ctx, W, H, model, theme, opts, 1e-6, k * 1000 / f);
    }
  };
  model.seek(range[0] - 1);
  model.seek(range[0]);

  // intro + content + outro, with short crossfades between them
  const fpsUsed = format === 'gif' ? gifFps : fps;
  const introN = Math.round(introSec(cards) * fpsUsed);
  const outroN = Math.round(outroSec(cards) * fpsUsed);
  const fade = Math.max(1, Math.round(0.4 * fpsUsed));
  const mainN = plan.frames;
  const drawFrame = async (i, f) => {
    if (i < introN) {
      const left = introN - i;
      const alpha = left <= fade ? left / fade : 1;
      if (alpha < 1) await drawAt(0, f);
      drawIntro(ctx, W, H, theme, cards.intro, i / introN, alpha);
    } else if (i < introN + mainN) {
      await drawAt(i - introN, f);
    } else {
      const j = i - introN - mainN;
      const alpha = Math.min(1, (j + 1) / fade);
      if (alpha < 1) await drawAt(mainN - 1, f);
      drawOutro(ctx, W, H, theme, cards.outro, j / outroN, alpha);
    }
  };
  plan.frames = introN + mainN + outroN;
  const content = { drawAt, mainN, introN, outroN };

  if (format === 'gif') return exportGif({ ctx, W, H, plan, drawAt: drawFrame, content, fps: gifFps, onProgress, cancelled, model, range, theme, cards });
  // the sound track: mixed and encoded up front, then laid in alongside the frames
  let audio = null, note = '';
  if (sound && sound.data) {
    onProgress(0, 'Mixing the sound…');
    audio = await prepareSound(sound.data, sound.urlFor, plan.frames / fps, format);
    if (audio && audio.skipped) { note = audio.skipped; audio = null; }
  }
  const withNote = (r) => (note ? Object.assign(r, { note }) : r);
  if (softMp4) {
    const r = await exportSoftMp4({ ctx, W, H, plan, drawAt: drawFrame, fps, onProgress, cancelled });
    if (audio) { onProgress(1, 'Adding the sound…'); r.bytes = await remuxWithSound(r.bytes, audio, fps); }
    return withNote(r);
  }
  if (typeof VideoEncoder !== 'undefined') {
    const r = await exportWebCodecs({ canvas, W, H, plan, drawAt: drawFrame, fps, format, onProgress, cancelled, audio });
    if (r) return withNote(r);
  }
  if (format === 'webm') return withNote(Object.assign(await exportRealtime({ canvas, plan, drawAt: drawFrame, fps, onProgress, cancelled }), audio ? { note: 'This VS Code records WebM in real time, so the sound track was left out. Try MP4.' } : {}));
  throw new Error('This video format is not supported here. Try WebM or GIF.');
}

async function exportWebCodecs({ canvas, W, H, plan, drawAt, fps, format, onProgress, cancelled, audio }) {
  let chosen = null;
  for (const [codec, muxCodec] of VIDEO_CODECS[format]) {
    try {
      const cfg = { codec, width: W, height: H, bitrate: bitrate(W, H, fps), framerate: fps };
      if ((await VideoEncoder.isConfigSupported(cfg)).supported) { chosen = { cfg, muxCodec }; break; }
    } catch (_) { /* next */ }
  }
  if (!chosen) return null;
  const lib = format === 'mp4' ? await import('./vendor/mp4-muxer.js') : await import('./vendor/webm-muxer.js');
  const target = new lib.ArrayBufferTarget();
  const audioCfg = audio ? { audio: { codec: audio.picked.mux, numberOfChannels: 2, sampleRate: 48000 } } : {};
  const muxer = format === 'mp4'
    ? new lib.Muxer(Object.assign({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory' }, audioCfg))
    : new lib.Muxer(Object.assign({ target, video: { codec: chosen.muxCodec, width: W, height: H, frameRate: fps } }, audioCfg));
  let failure = null;
  // sound goes in step with the frames (WebM needs the two interleaved)
  let ai = 0;
  const audioUpTo = (us) => { if (!audio) return; while (ai < audio.chunks.length && audio.chunks[ai].chunk.timestamp <= us) { muxer.addAudioChunk(audio.chunks[ai].chunk, audio.chunks[ai].meta); ai++; } };
  const encoder = new VideoEncoder({ output: (chunk, meta) => { audioUpTo(chunk.timestamp); muxer.addVideoChunk(chunk, meta); }, error: (e) => { failure = e; } });
  encoder.configure(chosen.cfg);
  const usPerFrame = 1e6 / fps;
  for (let k = 0; k < plan.frames; k++) {
    if (cancelled()) { try { encoder.close(); } catch (_) {} throw new Error('cancelled'); }
    if (failure) throw failure;
    await drawAt(k, fps);
    const vf = new VideoFrame(canvas, { timestamp: Math.round(k * usPerFrame), duration: Math.round(usPerFrame) });
    encoder.encode(vf, { keyFrame: k % (fps * 2) === 0 });
    vf.close();
    while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1));
    if (k % 10 === 0) { onProgress(k / plan.frames); await new Promise((r) => setTimeout(r, 0)); }
  }
  await encoder.flush();
  encoder.close();
  if (failure) throw failure;
  audioUpTo(Infinity);
  muxer.finalize();
  onProgress(1);
  return { bytes: new Uint8Array(target.buffer), ext: format, mime: format === 'mp4' ? 'video/mp4' : 'video/webm' };
}

async function canEncode(format, W, H, fps) {
  if (typeof VideoEncoder === 'undefined') return false;
  for (const [codec] of VIDEO_CODECS[format]) {
    try { if ((await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: bitrate(W, H, fps), framerate: fps })).supported) return true; } catch (_) { /* next */ }
  }
  return false;
}

// Bundled H.264 encoder (minih264 compiled to WebAssembly): slower, but works in any VS Code
let hmeLoading = null;
function loadHme() {
  if (window.HME) return Promise.resolve(window.HME);
  if (!hmeLoading) {
    hmeLoading = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      const nonced = document.querySelector('script[nonce]');
      if (nonced) el.nonce = nonced.nonce || nonced.getAttribute('nonce');
      el.src = new URL('./vendor/h264-mp4-encoder.js', import.meta.url).href;
      el.onload = () => resolve(window.HME);
      el.onerror = () => reject(new Error('Could not load the MP4 encoder.'));
      document.head.appendChild(el);
    });
  }
  return hmeLoading;
}

async function exportSoftMp4({ ctx, W, H, plan, drawAt, fps, onProgress, cancelled }) {
  const HME = await loadHme();
  const enc = await HME.createH264MP4Encoder();
  enc.width = W; enc.height = H; enc.frameRate = fps;
  enc.quantizationParameter = 23; // lower = sharper; code needs crisp text
  enc.speed = 8;
  enc.groupOfPictures = fps * 2;
  enc.initialize();
  try {
    for (let k = 0; k < plan.frames; k++) {
      if (cancelled()) throw new Error('cancelled');
      await drawAt(k, fps);
      enc.addFrameRgba(ctx.getImageData(0, 0, W, H).data);
      if (k % 5 === 0) { onProgress(k / plan.frames); await new Promise((r) => setTimeout(r, 0)); }
    }
    enc.finalize();
    const bytes = enc.FS.readFile(enc.outputFilename);
    onProgress(1);
    return { bytes, ext: 'mp4', mime: 'video/mp4' };
  } finally {
    try { enc.delete(); } catch (_) { /* already gone */ }
  }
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
    await drawAt(k, fps);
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

async function exportGif({ ctx, W, H, plan, drawAt, content, fps, onProgress, cancelled, model, range, theme, cards }) {
  // one palette for the whole GIF, from the finished code plus the cards (every colour in use)
  model.seek(range[1]);
  await content.drawAt(content.mainN - 1, fps);
  const parts = [ctx.getImageData(0, 0, W, H).data];
  if (content.outroN) { drawOutro(ctx, W, H, theme, cards.outro, 1, 1); parts.push(ctx.getImageData(0, 0, W, H).data); }
  if (content.introN) { drawIntro(ctx, W, H, theme, cards.intro, 1, 1); parts.push(ctx.getImageData(0, 0, W, H).data); }
  const all = new Uint8ClampedArray(parts.reduce((n, d) => n + d.length, 0));
  let off = 0; for (const d of parts) { all.set(d, off); off += d.length; }
  const palette = quantize(all, 256, { format: 'rgb444' });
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
    await drawAt(k, fps);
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
  const d = new Uint8ClampedArray([...ctx.getImageData(Math.floor(W * 0.3), Math.floor(H * 0.5), 1, Math.floor(H * 0.3)).data, ...ctx.getImageData(Math.floor(W * 0.8), Math.floor(H * 0.2), 1, Math.floor(H * 0.6)).data, ...ctx.getImageData(Math.floor(W * 0.2), Math.floor(H * 0.85), Math.floor(W * 0.6), 1).data]);
  let h = 0;
  for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
  return h;
}
