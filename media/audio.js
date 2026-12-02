// Pawplay sound: the clips on a video's sound track, mixing them, and putting the mix into the video.
//
// A sound track lives on the recording as tape.audio:
//   { master: 1, clips: [{ id, file, name, start, in, out, length, volume, fadeIn, fadeOut, muted }] }
// Times are seconds. `start` is where the clip begins in the finished video (intro card included);
// `in`/`out` trim the source file; `length` is the source file's full length.

export const RATE = 48000;

export function emptySound() { return { master: 1, clips: [] }; }

let nextId = 1;
const newId = () => `c${Date.now().toString(36)}${(nextId++).toString(36)}`;

export const clipDuration = (c) => Math.max(0, c.out - c.in);
export const clipEnd = (c) => c.start + clipDuration(c);

export function addClip(sound, file, name, length, at = 0) {
  const c = { id: newId(), file, name, start: Math.max(0, at), in: 0, out: length, length, volume: 1, fadeIn: 0, fadeOut: 0, muted: false };
  sound.clips.push(c);
  return c;
}

// split a clip in two at video time t; returns the new right-hand clip (or null if t isn't inside it)
export function splitClip(sound, id, t) {
  const c = sound.clips.find((x) => x.id === id);
  if (!c || t <= c.start + 0.05 || t >= clipEnd(c) - 0.05) return null;
  const cut = c.in + (t - c.start);
  const right = Object.assign({}, c, { id: newId(), start: t, in: cut, fadeIn: 0 });
  c.out = cut;
  c.fadeOut = 0;
  sound.clips.splice(sound.clips.indexOf(c) + 1, 0, right);
  return right;
}

export function removeClip(sound, id) { sound.clips = sound.clips.filter((c) => c.id !== id); }

// drag the clip; keeps it inside the video
export function moveClip(sound, id, start, videoLength) {
  const c = sound.clips.find((x) => x.id === id);
  if (!c) return;
  const maxStart = videoLength ? Math.max(0, videoLength - 0.1) : Infinity;
  c.start = Math.max(0, Math.min(maxStart, start));
}

// trim either edge to video time t; the clip's audio stays where it is in the video
export function trimClip(sound, id, edge, t) {
  const c = sound.clips.find((x) => x.id === id);
  if (!c) return;
  if (edge === 'start') {
    const delta = Math.max(-c.in, Math.min(clipDuration(c) - 0.1, t - c.start));
    c.in += delta; c.start += delta;
  } else {
    c.out = Math.max(c.in + 0.1, Math.min(c.length, c.in + (t - c.start)));
  }
  c.fadeIn = Math.min(c.fadeIn, clipDuration(c));
  c.fadeOut = Math.min(c.fadeOut, clipDuration(c) - c.fadeIn);
}

// ---------- decoding ----------
const cache = new Map();
export function loadBuffer(url) {
  if (!cache.has(url)) {
    cache.set(url, (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Couldn't load the audio file (${res.status}).`);
      const data = await res.arrayBuffer();
      const ctx = new OfflineAudioContext(2, 1, RATE);
      try { return await ctx.decodeAudioData(data); }
      catch (_) { throw new Error("Couldn't read this audio file. MP3, WAV, OGG and FLAC work everywhere."); }
    })());
    cache.get(url).catch(() => cache.delete(url));
  }
  return cache.get(url);
}

// min/max pairs for drawing a waveform, `n` columns over the whole source file
export function peaks(buffer, n) {
  const out = new Float32Array(n * 2);
  const ch = [buffer.getChannelData(0), buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : buffer.getChannelData(0)];
  const per = buffer.length / n;
  for (let i = 0; i < n; i++) {
    let lo = 0, hi = 0;
    const a = Math.floor(i * per), b = Math.min(buffer.length, Math.floor((i + 1) * per));
    const step = Math.max(1, Math.floor((b - a) / 200));
    for (let j = a; j < b; j += step) { const v = (ch[0][j] + ch[1][j]) / 2; if (v < lo) lo = v; if (v > hi) hi = v; }
    out[i * 2] = lo; out[i * 2 + 1] = hi;
  }
  // scale to the loudest point, so quiet files still show their shape
  let max = 0;
  for (let i = 0; i < out.length; i++) max = Math.max(max, Math.abs(out[i]));
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] /= max;
  return out;
}

// ---------- mixing ----------
// renders the whole sound track; buffers: Map(file -> AudioBuffer)
export async function mix(sound, buffers, seconds) {
  const frames = Math.max(1, Math.ceil(seconds * RATE));
  const ctx = new OfflineAudioContext(2, frames, RATE);
  const master = ctx.createGain();
  master.gain.value = sound.master == null ? 1 : sound.master;
  master.connect(ctx.destination);
  for (const c of sound.clips) {
    const buf = buffers.get(c.file);
    const dur = clipDuration(c);
    if (!buf || c.muted || dur <= 0 || c.start >= seconds) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const v = Math.max(0, c.volume == null ? 1 : c.volume);
    const t0 = c.start, t1 = c.start + dur;
    g.gain.setValueAtTime(c.fadeIn > 0 ? 0 : v, t0);
    if (c.fadeIn > 0) g.gain.linearRampToValueAtTime(v, t0 + c.fadeIn);
    if (c.fadeOut > 0) { g.gain.setValueAtTime(v, Math.max(t0 + c.fadeIn, t1 - c.fadeOut)); g.gain.linearRampToValueAtTime(0, t1); }
    src.connect(g).connect(master);
    src.start(t0, c.in, dur);
  }
  return ctx.startRendering();
}

export function hasSound(sound) { return !!(sound && sound.clips && sound.clips.some((c) => !c.muted && clipDuration(c) > 0)); }

// ---------- encoding ----------
const CODECS = {
  aac: { codec: 'mp4a.40.2', mux: { mp4: 'aac' } },
  opus: { codec: 'opus', mux: { mp4: 'opus', webm: 'A_OPUS' } },
};

// AAC plays everywhere, so MP4 prefers it; Chromium without AAC falls back to Opus (VLC, browsers, Windows play it)
export async function pickCodec(format) {
  if (typeof AudioEncoder === 'undefined') return null;
  const order = format === 'mp4' ? ['aac', 'opus'] : ['opus'];
  for (const name of order) {
    try {
      const r = await AudioEncoder.isConfigSupported({ codec: CODECS[name].codec, sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 });
      if (r.supported) return { name, codec: CODECS[name].codec, mux: CODECS[name].mux[format] };
    } catch (_) { /* next */ }
  }
  return null;
}

// encodes an AudioBuffer; returns [{ chunk, meta }] in time order
export async function encode(buffer, picked) {
  const out = [];
  let failure = null;
  const enc = new AudioEncoder({ output: (chunk, meta) => out.push({ chunk, meta }), error: (e) => { failure = e; } });
  enc.configure({ codec: picked.codec, sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 });
  const L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  const block = 4800; // 0.1 s
  for (let i = 0; i < buffer.length; i += block) {
    const n = Math.min(block, buffer.length - i);
    const planar = new Float32Array(n * 2);
    planar.set(L.subarray(i, i + n), 0);
    planar.set(R.subarray(i, i + n), n);
    const data = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / RATE * 1e6), data: planar });
    enc.encode(data);
    data.close();
    if (failure) throw failure;
    if (enc.encodeQueueSize > 20) await new Promise((r) => setTimeout(r, 0));
  }
  await enc.flush();
  enc.close();
  if (failure) throw failure;
  return out;
}

// everything the exporter needs: mix + encode, or null when there's no sound (or no audio encoder)
export async function prepareSound(sound, urlFor, seconds, format) {
  if (!hasSound(sound) || format === 'gif') return null;
  const picked = await pickCodec(format);
  if (!picked) return { skipped: 'This VS Code can’t encode audio, so the video was saved without sound.' };
  const buffers = new Map();
  for (const c of sound.clips) if (!buffers.has(c.file)) buffers.set(c.file, await loadBuffer(urlFor(c.file)));
  const mixed = await mix(sound, buffers, seconds);
  const chunks = await encode(mixed, picked);
  return { picked, chunks, mixed };
}

// ---------- re-muxing the bundled encoder's MP4 with sound ----------
// The bundled H.264 encoder writes a finished, video-only MP4. Read its frames back out
// (one track, stsz/stco/stsc/stss/stts) and write a new MP4 with the sound added.
export function readMp4Video(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = (o) => String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
  const boxes = (start, end) => {
    const out = [];
    for (let o = start; o + 8 <= end;) {
      let size = dv.getUint32(o), head = 8;
      if (size === 1) { size = Number(dv.getBigUint64(o + 8)); head = 16; }
      if (size === 0) size = end - o;
      out.push({ type: type(o), start: o, body: o + head, end: o + size });
      o += size;
    }
    return out;
  };
  const find = (list, t) => list.find((b) => b.type === t);
  const path = (list, ...names) => { let cur = null, l = list; for (const n of names) { cur = find(l, n); if (!cur) return null; l = boxes(cur.body, cur.end); } return cur; };
  const top = boxes(0, bytes.length);
  const stbl = path(top, 'moov', 'trak', 'mdia', 'minf', 'stbl');
  const mdhd = path(top, 'moov', 'trak', 'mdia', 'mdhd');
  if (!stbl || !mdhd) throw new Error('Unexpected MP4 layout');
  const st = boxes(stbl.body, stbl.end);
  const full = (b) => b.body + 4; // skip version/flags
  const timescale = dv.getUint8(mdhd.body) === 1 ? dv.getUint32(mdhd.body + 20) : dv.getUint32(mdhd.body + 12);
  // sample sizes
  const stsz = find(st, 'stsz');
  const fixed = dv.getUint32(full(stsz)), count = dv.getUint32(full(stsz) + 4);
  const sizes = [];
  for (let i = 0; i < count; i++) sizes.push(fixed || dv.getUint32(full(stsz) + 8 + i * 4));
  // chunk offsets
  const stco = find(st, 'stco') || find(st, 'co64');
  const nChunks = dv.getUint32(full(stco));
  const offsets = [];
  for (let i = 0; i < nChunks; i++) offsets.push(stco.type === 'co64' ? Number(dv.getBigUint64(full(stco) + 4 + i * 8)) : dv.getUint32(full(stco) + 4 + i * 4));
  // samples per chunk
  const stsc = find(st, 'stsc');
  const nStsc = dv.getUint32(full(stsc));
  const runs = [];
  for (let i = 0; i < nStsc; i++) runs.push([dv.getUint32(full(stsc) + 4 + i * 12), dv.getUint32(full(stsc) + 8 + i * 12)]);
  // key frames (no stss = all key)
  const stss = find(st, 'stss');
  const keys = new Set();
  if (stss) { const n = dv.getUint32(full(stss)); for (let i = 0; i < n; i++) keys.add(dv.getUint32(full(stss) + 4 + i * 4) - 1); }
  // durations
  const stts = find(st, 'stts');
  const durations = [];
  const nStts = dv.getUint32(full(stts));
  for (let i = 0; i < nStts; i++) { const c = dv.getUint32(full(stts) + 4 + i * 8), d = dv.getUint32(full(stts) + 8 + i * 8); for (let k = 0; k < c; k++) durations.push(d); }
  // avcC (the decoder config) from stsd > avc1
  const stsd = find(st, 'stsd');
  const avc1 = boxes(full(stsd) + 4, stsd.end)[0];
  const avcC = find(boxes(avc1.body + 78, avc1.end), 'avcC');
  const description = bytes.slice(avcC.body, avcC.end);
  const width = dv.getUint16(avc1.body + 24), height = dv.getUint16(avc1.body + 26);
  // walk chunks -> samples
  const samples = [];
  let s = 0;
  for (let ci = 0; ci < nChunks; ci++) {
    let per = runs[0][1];
    for (const [first, n] of runs) if (ci + 1 >= first) per = n;
    let o = offsets[ci];
    for (let k = 0; k < per && s < count; k++, s++) { samples.push({ offset: o, size: sizes[s], key: !stss || keys.has(s), duration: durations[s] || durations[durations.length - 1] }); o += sizes[s]; }
  }
  let t = 0;
  for (const smp of samples) { smp.time = t; t += smp.duration; }
  const codec = 'avc1.' + [...description.slice(1, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { samples, timescale, description, width, height, codec };
}

export async function remuxWithSound(videoBytes, sound, fps) {
  const lib = await import('./vendor/mp4-muxer.js');
  const v = readMp4Video(videoBytes);
  const target = new lib.ArrayBufferTarget();
  const muxer = new lib.Muxer({
    target,
    video: { codec: 'avc', width: v.width, height: v.height, frameRate: fps },
    audio: { codec: sound.picked.mux, numberOfChannels: 2, sampleRate: RATE },
    fastStart: 'in-memory',
  });
  const meta = { decoderConfig: { codec: v.codec, codedWidth: v.width, codedHeight: v.height, description: v.description } };
  const us = (x) => Math.round(x / v.timescale * 1e6);
  let ai = 0;
  v.samples.forEach((smp, i) => {
    const ts = us(smp.time);
    while (ai < sound.chunks.length && sound.chunks[ai].chunk.timestamp <= ts) { muxer.addAudioChunk(sound.chunks[ai].chunk, sound.chunks[ai].meta); ai++; }
    muxer.addVideoChunkRaw(videoBytes.subarray(smp.offset, smp.offset + smp.size), smp.key ? 'key' : 'delta', ts, us(smp.duration), i === 0 ? meta : undefined);
  });
  for (; ai < sound.chunks.length; ai++) muxer.addAudioChunk(sound.chunks[ai].chunk, sound.chunks[ai].meta);
  muxer.finalize();
  return new Uint8Array(target.buffer);
}
