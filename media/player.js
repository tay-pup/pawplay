import { TapeModel, fmtTime } from './tape.js';
import { Renderer, THEMES, matchTheme } from './render.js';
import { exportTape, supportedFormats, estimate, frameSize } from './export.js';
import { bindChoice, setChoice, SPEEDS } from './ui.js';

const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
const send = (type, extra) => vscode.postMessage(Object.assign({ type }, extra || {}));
const canvas = $('view');
const ctx = canvas.getContext('2d', { alpha: false });
const renderer = new Renderer();

let model = null, tape = null, settings = {}, formats = null, folder = '';
let t = 0, playing = false, speed = 1, lastFrame = 0, trim = null, exporting = false, cancelFlag = false, scrubbing = false;
let ex = { format: 'video', res: '1080', fps: 60, speed: 1, part: 'all' };

const tall = () => settings['view.aspect'] === 'tall';
const themeOf = (id) => (id === 'match' || !THEMES[id] ? matchTheme(getComputedStyle(document.documentElement)) : THEMES[id]);
const theme = () => themeOf(settings['view.theme'] || 'match');
const view = () => ({ frame: settings['view.frame'] || 'window', fontSize: +settings['view.fontSize'] || 30, lineNumbers: settings['view.lineNumbers'] !== false, tabs: true, caption: (settings['view.title'] || '').trim(), formatMarkdown: settings['view.formatMarkdown'] !== false });
const range = () => (trim ? [trim[0], trim[1]] : [0, model.duration]);
const set = (key, value) => { settings[key] = value; send('setting', { key, value }); };

function fit() {
  const stage = $('stage');
  const dpr = window.devicePixelRatio || 1;
  const w = stage.clientWidth - 28, h = stage.clientHeight - 28;
  const ar = tall() ? 9 / 16 : 16 / 9;
  let cw = w, ch = Math.round(w / ar);
  if (ch > h) { ch = h; cw = Math.round(h * ar); }
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  canvas.width = Math.max(2, Math.round(cw * dpr)); canvas.height = Math.max(2, Math.round(ch * dpr));
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!model || exporting) return;
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  const [a, b] = range();
  if (playing) { t += dt * 1000 * speed; if (t >= b) { t = b; playing = false; paintPlay(); } }
  model.seek(t);
  renderer.draw(ctx, canvas.width, canvas.height, model, theme(), view(), dt, now);
  $('time').textContent = `${fmtTime(t - a)} / ${fmtTime(b - a)}`;
  if (!scrubbing) $('scrub').value = String(model.duration ? t / model.duration * 1000 : 0);
}

function paintPlay() {
  $('play').innerHTML = `<i class="codicon codicon-${playing ? 'debug-pause' : 'play'}"></i>`;
}
function togglePlay() {
  const [a, b] = range();
  if (!playing && t >= b - 1) { t = a; renderer.resetCamera(); }
  if (!playing && t < a) t = a;
  playing = !playing;
  paintPlay();
}

function paintTrim() {
  const band = $('trimband');
  $('clearTrim').classList.toggle('hidden', !trim);
  if (!trim || !model.duration) { band.style.display = 'none'; $('trimInfo').textContent = 'Whole recording'; return; }
  band.style.display = 'block';
  band.style.left = (trim[0] / model.duration * 100) + '%';
  band.style.width = ((trim[1] - trim[0]) / model.duration * 100) + '%';
  $('trimInfo').textContent = `Clip ${fmtTime(trim[0])} → ${fmtTime(trim[1])} (${fmtTime(trim[1] - trim[0])})`;
}
function setTrim(next) {
  trim = next && next[1] - next[0] > 200 ? next : null;
  if (trim) t = Math.min(Math.max(t, trim[0]), trim[1]);
  paintTrim();
  send('trim', { trim });
}

// ---------- side panel ----------
// a little "code" chip in the theme's colours: easy to tell apart at a glance
function drawChip(g, W, H, th) {
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = th.title; g.fillRect(0, 0, W, 14);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(10 + i * 9, 7, 3, 0, 7); g.fill(); });
  const rows = [[['kw', 22], ['type', 30], ['punct', 8]], [['ctrl', 18], ['fn', 34], ['str', 30]], [['com', 56]], [['kw', 16], ['plain', 24], ['num', 14]]];
  rows.forEach((r, i) => {
    let x = 10 + (i === 1 || i === 3 ? 12 : 0);
    for (const [cls, w] of r) { g.fillStyle = th.tok[cls] || th.fg; g.fillRect(x, 22 + i * 14, w, 7); x += w + 6; }
  });
  g.fillStyle = th.cursor; g.fillRect(W - 22, 22 + 14 * 3 - 1, 3, 10);
}

function buildSwatches() {
  const box = $('themes');
  box.innerHTML = '';
  for (const id of ['match', ...Object.keys(THEMES)]) {
    const b = document.createElement('button');
    b.className = 'swatch'; b.dataset.v = id; b.title = id === 'match' ? 'Match VS Code' : THEMES[id].label;
    const c = document.createElement('canvas'); c.width = 160; c.height = 80;
    drawChip(c.getContext('2d'), c.width, c.height, themeOf(id));
    const s = document.createElement('span'); s.textContent = id === 'match' ? 'Match' : THEMES[id].label.replace('Modern', '').replace('Shades of ', '').trim();
    b.append(c, s);
    box.appendChild(b);
  }
  bindChoice(box, (v) => set('view.theme', v));
}

let wired = false;
function initControls() {
  buildSwatches();
  setChoice($('themes'), settings['view.theme'] || 'match');
  setChoice($('aspect'), settings['view.aspect'] || 'wide');
  setChoice($('frame'), settings['view.frame'] || 'window');
  $('fontSize').value = settings['view.fontSize'] || 30; $('fontOut').textContent = $('fontSize').value + ' px';
  $('videoTitle').value = settings['view.title'] || '';
  $('lineNumbers').checked = settings['view.lineNumbers'] !== false;
  $('speed').innerHTML = SPEEDS.map((s) => `<option value="${s}">${s}x</option>`).join('');
  $('speed').value = String(speed);
  if (wired) return;
  wired = true;

  bindChoice($('aspect'), (v) => { set('view.aspect', v); renderer.resetCamera(); fit(); });
  bindChoice($('frame'), (v) => set('view.frame', v));
  $('fontSize').oninput = (e) => { set('view.fontSize', +e.target.value); $('fontOut').textContent = e.target.value + ' px'; };
  $('videoTitle').oninput = (e) => set('view.title', e.target.value);
  $('lineNumbers').onchange = (e) => set('view.lineNumbers', e.target.checked);
  $('play').onclick = togglePlay;
  $('restart').onclick = () => { t = range()[0]; renderer.resetCamera(); playing = true; paintPlay(); };
  $('speed').onchange = (e) => { speed = +e.target.value; };
  $('scrub').oninput = (e) => { scrubbing = true; t = +e.target.value / 1000 * model.duration; if (trim) t = Math.min(Math.max(t, trim[0]), trim[1]); };
  $('scrub').onchange = () => { scrubbing = false; };
  $('markIn').onclick = () => setTrim([t, trim ? trim[1] : model.duration]);
  $('markOut').onclick = () => setTrim([trim ? trim[0] : 0, t]);
  $('clearTrim').onclick = () => setTrim(null);
  $('exportBtn').onclick = openExport;
  $('openSettings').onclick = () => send('openSettings');

  bindChoice($('exFormat'), (v) => { ex.format = v; set('export.format', v); paintExport(); });
  bindChoice($('exRes'), (v) => { ex.res = v; set('export.resolution', v); paintExport(); });
  bindChoice($('exFps'), (v) => { ex.fps = +v; set('export.fps', +v); paintExport(); });
  bindChoice($('exPart'), (v) => { ex.part = v; paintExport(); });
  $('exSpeed').innerHTML = SPEEDS.map((s) => `<option value="${s}">${s === 1 ? '1x (real time)' : s + 'x'}</option>`).join('');
  $('exSpeed').onchange = (e) => { ex.speed = +e.target.value; set('export.speed', ex.speed); paintExport(); };
  $('exChange').onclick = () => send('pickFolder');
  $('exportGo').onclick = runExport;
  $('exportCancel').onclick = () => { if (exporting) cancelFlag = true; else $('exportDlg').close(); };
  $('exportX').onclick = () => { if (exporting) cancelFlag = true; else $('exportDlg').close(); };

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT'].includes(e.target.tagName) || $('exportDlg').open) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.key === 'ArrowRight') t = Math.min(range()[1], t + 5000 * Math.max(1, speed / 5));
    if (e.key === 'ArrowLeft') t = Math.max(range()[0], t - 5000 * Math.max(1, speed / 5));
    if (e.key === 'i') $('markIn').click();
    if (e.key === 'o') $('markOut').click();
  });
}

// ---------- export ----------
const videoType = () => (settings['export.videoType'] === 'webm' ? 'webm' : 'mp4');

async function openExport() {
  playing = false; paintPlay();
  if (!formats) formats = await supportedFormats();
  ex = {
    format: ['video', 'gif', 'pawplay'].includes(settings['export.format']) ? settings['export.format'] : 'video',
    res: String(settings['export.resolution'] || '1080'),
    fps: +(settings['export.fps'] || 60),
    speed: +(settings['export.speed'] || speed),
    part: trim ? 'clip' : 'all'
  };
  setChoice($('exFormat'), ex.format); setChoice($('exRes'), ex.res); setChoice($('exFps'), ex.fps); setChoice($('exPart'), ex.part);
  $('exSpeed').value = String(ex.speed);
  $('exPart').querySelector('[data-v="clip"]').disabled = !trim;
  $('exProgress').classList.add('hidden'); $('exLabel').textContent = ''; $('exBar').style.width = '0'; $('exDone').textContent = '';
  $('exportGo').disabled = false; $('exportCancel').textContent = 'Close';
  paintExport();
  $('exportDlg').showModal();
}

function paintExport() {
  const isVideo = ex.format !== 'pawplay';
  $('exVideoOpts').classList.toggle('hidden', !isVideo);
  $('exVideoNote').textContent = videoType() === 'webm' ? 'WebM (change in Settings)' : 'MP4, plays everywhere';
  $('exFolder').textContent = folder;
  if (!isVideo) { $('exEstimate').textContent = 'Saves the recording itself. Anyone with Pawplay can open and replay it.'; return; }
  const r = ex.part === 'clip' && trim ? trim : [0, model.duration];
  const fps = ex.format === 'gif' ? Math.min(ex.fps, 50) : ex.fps;
  const est = estimate(r, ex.speed, fps);
  const [W, H] = frameSize(ex.res, tall() ? 'tall' : 'wide');
  let note = `${W}×${H}, ${fmtTime(est.seconds * 1000)} long.`;
  if (ex.format === 'video' && videoType() === 'mp4' && formats && !formats.mp4Fast) {
    const rate = 10 * (1920 * 1080) / (W * H);
    note += ` Uses Pawplay's built-in MP4 encoder: about ${fmtTime(est.frames / rate * 1000)} to make.`;
  }
  if (ex.format === 'gif' && ex.fps > 50) note += ' GIFs top out at 50 fps.';
  if (ex.format === 'gif' && +ex.res >= 1080) note += ' Tip: 720p keeps GIFs small.';
  $('exEstimate').textContent = note;
}

async function runExport() {
  if (ex.format === 'pawplay') { $('exportDlg').close(); send('exportTape'); return; }
  const fmt = ex.format === 'gif' ? 'gif' : videoType();
  const path = await ask({ type: 'pickPath', ext: fmt });
  if (!path) return;
  exporting = true; cancelFlag = false;
  $('exportGo').disabled = true; $('exportCancel').textContent = 'Cancel'; $('exDone').textContent = '';
  $('exProgress').classList.remove('hidden');
  const started = performance.now();
  const progress = (p) => {
    $('exBar').style.width = (p * 100).toFixed(1) + '%';
    const el = (performance.now() - started) / 1000;
    const left = p > 0.03 ? el / p - el : 0;
    $('exLabel').textContent = `Making your ${fmt.toUpperCase()}… ${Math.round(p * 100)}%${left > 1 ? ` · about ${fmtTime(left * 1000)} left` : ''}`;
    send('progress', { pct: p, label: `Exporting ${fmt.toUpperCase()} ${ex.res}p${tall() ? ' vertical' : ''}` });
  };
  try {
    const exportModel = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    const r = ex.part === 'clip' && trim ? trim : [0, model.duration];
    const out = await exportTape({ model: exportModel, theme: theme(), view: view(), format: fmt, height: ex.res, aspect: tall() ? 'tall' : 'wide', fps: ex.fps, speed: ex.speed, range: r, onProgress: progress, cancelled: () => cancelFlag });
    $('exLabel').textContent = 'Saving…';
    await sendFile(path, out.bytes);
    $('exLabel').textContent = '';
    $('exDone').textContent = `✓ Saved ${(out.bytes.length / 1048576).toFixed(1)} MB`;
    send('exported', { path, size: out.bytes.length });
  } catch (e) {
    $('exLabel').textContent = e.message === 'cancelled' ? 'Cancelled.' : `Export failed: ${e.message}`;
    send('progress', { pct: -1 });
  } finally {
    exporting = false;
    $('exportGo').disabled = false; $('exportCancel').textContent = 'Close';
    renderer.resetCamera();
  }
}

let reqId = 0;
const waiting = new Map();
function ask(msg) { return new Promise((resolve) => { const id = ++reqId; waiting.set(id, resolve); vscode.postMessage(Object.assign({ id }, msg)); }); }

async function sendFile(path, bytes) {
  const CHUNK = 3 * 1024 * 1024;
  const total = Math.ceil(bytes.length / CHUNK) || 1;
  for (let i = 0; i < total; i++) {
    const part = bytes.subarray(i * CHUNK, (i + 1) * CHUNK);
    let bin = '';
    for (let j = 0; j < part.length; j += 0x8000) bin += String.fromCharCode.apply(null, part.subarray(j, j + 0x8000));
    await ask({ type: 'writeChunk', path, index: i, total, data: btoa(bin) });
  }
}

window.addEventListener('message', (e) => {
  const m = e.data;
  if (m.type === 'reply' && waiting.has(m.id)) { waiting.get(m.id)(m.value); waiting.delete(m.id); return; }
  if (m.type === 'load') {
    tape = m.tape; settings = m.settings || {}; folder = m.folder || '';
    model = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    trim = tape.trim && tape.trim[1] > tape.trim[0] ? tape.trim.slice() : null;
    t = trim ? trim[0] : 0;
    speed = +(settings['export.speed'] || 1);
    $('title').textContent = m.name || 'Recording';
    $('meta').textContent = `${tape.files.length} file${tape.files.length === 1 ? '' : 's'} · ${fmtTime(model.duration)} · ${tape.kind === 'auto' ? 'auto-typed' : 'recorded'}`;
    initControls(); paintTrim(); fit();
    playing = !!m.autoplay; paintPlay();
    if (m.autoExport) openExport();
  }
  if (m.type === 'settings') {
    const aspectChanged = m.settings['view.aspect'] !== settings['view.aspect'];
    Object.assign(settings, m.settings);
    if (!model) return;
    setChoice($('themes'), settings['view.theme'] || 'match');
    setChoice($('aspect'), settings['view.aspect'] || 'wide');
    setChoice($('frame'), settings['view.frame'] || 'window');
    if (aspectChanged) { renderer.resetCamera(); fit(); }
  }
  if (m.type === 'folder') { folder = m.folder; if ($('exportDlg').open) paintExport(); }
  if (m.type === 'export') openExport();
});

window.addEventListener('resize', fit);
requestAnimationFrame(frame);
send('ready');
