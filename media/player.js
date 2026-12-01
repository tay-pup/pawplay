import { TapeModel, fmtTime } from './tape.js';
import { Renderer, THEMES, matchTheme } from './render.js';
import { exportTape, supportedFormats, estimate, RESOLUTIONS } from './export.js';

const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d', { alpha: false });
const renderer = new Renderer();

let model = null, tape = null, settings = {}, formats = null;
let t = 0, playing = false, speed = 1, lastFrame = 0, trim = null, exporting = false, cancelFlag = false;

const SPEEDS = [0.5, 1, 2, 3, 5, 10, 25, 50, 100, 250];

function theme() {
  const id = settings['view.theme'] || 'match';
  return id === 'match' || !THEMES[id] ? matchTheme(getComputedStyle(document.documentElement)) : THEMES[id];
}
function view() {
  return { frame: settings['view.frame'] || 'window', fontSize: +settings['view.fontSize'] || 30, lineNumbers: settings['view.lineNumbers'] !== false, watermark: !!settings['view.watermark'], tabs: true };
}
function range() { return trim ? [trim[0], trim[1]] : [0, model.duration]; }

function fit() {
  const stage = $('stage');
  const dpr = window.devicePixelRatio || 1;
  const w = stage.clientWidth, h = stage.clientHeight;
  let cw = w, ch = Math.round(w * 9 / 16);
  if (ch > h) { ch = h; cw = Math.round(h * 16 / 9); }
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!model || exporting) return;
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  const [a, b] = range();
  if (playing) {
    t += dt * 1000 * speed;
    if (t >= b) { t = b; playing = false; updateButtons(); }
  }
  model.seek(t);
  renderer.draw(ctx, canvas.width, canvas.height, model, theme(), view(), dt, now);
  $('time').textContent = `${fmtTime(t - a)} / ${fmtTime(b - a)}`;
  if (!scrubbing) $('scrub').value = String(model.duration ? t / model.duration * 1000 : 0);
}
let scrubbing = false;

function updateButtons() {
  $('play').innerHTML = playing ? '<i class="codicon codicon-debug-pause"></i>' : '<i class="codicon codicon-play"></i>';
  $('play').title = playing ? 'Pause (Space)' : 'Play (Space)';
}

function paintTrim() {
  const el = $('trimband');
  if (!trim || !model.duration) { el.style.display = 'none'; $('trimInfo').textContent = ''; return; }
  el.style.display = 'block';
  el.style.left = (trim[0] / model.duration * 100) + '%';
  el.style.width = ((trim[1] - trim[0]) / model.duration * 100) + '%';
  $('trimInfo').textContent = `Clip ${fmtTime(trim[0])}–${fmtTime(trim[1])}`;
}

function setTrim(next, persist = true) {
  trim = next && next[1] - next[0] > 200 ? next : null;
  if (trim) t = Math.min(Math.max(t, trim[0]), trim[1]);
  paintTrim();
  if (persist) vscode.postMessage({ type: 'trim', trim });
}

function setSetting(key, value) {
  settings[key] = value;
  vscode.postMessage({ type: 'setting', key, value });
}

function fillSelect(sel, items, value) {
  sel.innerHTML = '';
  for (const [v, label, disabled] of items) {
    const o = document.createElement('option');
    o.value = v; o.textContent = label; if (disabled) o.disabled = true;
    sel.appendChild(o);
  }
  sel.value = String(value);
}

function initControls() {
  fillSelect($('speed'), SPEEDS.map((s) => [s, `${s}x`]), speed);
  fillSelect($('theme'), [['match', 'Match VS Code'], ...Object.entries(THEMES).map(([k, v]) => [k, v.label])], settings['view.theme'] || 'match');
  fillSelect($('frameStyle'), [['window', 'Window'], ['full', 'Full screen']], settings['view.frame'] || 'window');
  $('fontSize').value = settings['view.fontSize'] || 30;
  $('lineNumbers').checked = settings['view.lineNumbers'] !== false;
  $('watermark').checked = !!settings['view.watermark'];

  $('play').onclick = togglePlay;
  $('restart').onclick = () => { t = range()[0]; renderer.resetCamera(); playing = true; updateButtons(); };
  $('speed').onchange = (e) => { speed = +e.target.value; };
  $('scrub').oninput = (e) => { scrubbing = true; t = +e.target.value / 1000 * model.duration; if (trim) t = Math.min(Math.max(t, trim[0]), trim[1]); };
  $('scrub').onchange = () => { scrubbing = false; };
  $('theme').onchange = (e) => setSetting('view.theme', e.target.value);
  $('frameStyle').onchange = (e) => setSetting('view.frame', e.target.value);
  $('fontSize').oninput = (e) => setSetting('view.fontSize', +e.target.value);
  $('lineNumbers').onchange = (e) => setSetting('view.lineNumbers', e.target.checked);
  $('watermark').onchange = (e) => setSetting('view.watermark', e.target.checked);
  $('markIn').onclick = () => setTrim([t, trim ? trim[1] : model.duration]);
  $('markOut').onclick = () => setTrim([trim ? trim[0] : 0, t]);
  $('clearTrim').onclick = () => setTrim(null);
  $('exportBtn').onclick = openExport;
  $('exportCancel').onclick = () => { if (exporting) cancelFlag = true; else $('exportDlg').close(); };
  $('exportGo').onclick = runExport;
  for (const id of ['exFormat', 'exRes', 'exFps', 'exSpeed', 'exUseTrim']) $(id).onchange = updateEstimate;

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || $('exportDlg').open) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.key === 'ArrowRight') t = Math.min(range()[1], t + 5000 * Math.max(1, speed / 5));
    if (e.key === 'ArrowLeft') t = Math.max(range()[0], t - 5000 * Math.max(1, speed / 5));
    if (e.key === 'i') $('markIn').click();
    if (e.key === 'o') $('markOut').click();
  });
}

function togglePlay() {
  const [a, b] = range();
  if (!playing && t >= b - 1) { t = a; renderer.resetCamera(); }
  if (!playing && t < a) t = a;
  playing = !playing;
  updateButtons();
}

async function openExport() {
  playing = false; updateButtons();
  if (!formats) formats = await supportedFormats();
  fillSelect($('exFormat'), [
    ['webm', 'Video · WebM', !formats.webm],
    ['mp4', formats.mp4 ? 'Video · MP4' : 'Video · MP4 (not supported in this VS Code)', !formats.mp4],
    ['gif', 'GIF'],
    ['pawplay', 'Shareable .pawplay recording']
  ], (settings['export.format'] === 'mp4' && !formats.mp4) ? 'webm' : (settings['export.format'] || 'webm'));
  fillSelect($('exRes'), Object.keys(RESOLUTIONS).map((h) => [h, `${h}p`]), settings['export.resolution'] || '1080');
  fillSelect($('exFps'), [[30, '30 fps'], [60, '60 fps']], settings['export.fps'] || 30);
  fillSelect($('exSpeed'), SPEEDS.map((s) => [s, `${s}x`]), settings['export.speed'] || speed);
  $('exUseTrim').checked = !!trim; $('exUseTrim').disabled = !trim;
  $('exProgress').style.display = 'none';
  $('exLabel').textContent = '';
  $('exBar').style.width = '0';
  $('exportGo').disabled = false;
  $('exportCancel').textContent = 'Close';
  updateEstimate();
  $('exportDlg').showModal();
}

function updateEstimate() {
  const fmt = $('exFormat').value;
  const isVideo = fmt !== 'pawplay';
  for (const id of ['exRes', 'exFps', 'exSpeed']) $(id).disabled = !isVideo;
  $('exUseTrim').disabled = !isVideo || !trim;
  if (!isVideo) { $('exEstimate').textContent = 'Saves the recording itself. Anyone with Pawplay can open it and replay it.'; return; }
  const r = $('exUseTrim').checked && trim ? trim : [0, model.duration];
  const est = estimate(r, +$('exSpeed').value, +$('exFps').value);
  let note = `Output length ≈ ${fmtTime(est.seconds * 1000)} (${est.frames} frames).`;
  if (fmt === 'gif' && +$('exFps').value > 50) note += ' GIFs top out at 50 fps, so it will use 50.';
  if (fmt === 'gif' && +$('exRes').value >= 1080) note += ' Big GIFs get large: 720p is usually plenty.';
  $('exEstimate').textContent = note;
}

async function runExport() {
  const format = $('exFormat').value;
  setSetting('export.format', format);
  if (format === 'pawplay') { $('exportDlg').close(); vscode.postMessage({ type: 'exportTape' }); return; }
  const height = +$('exRes').value, fps = +$('exFps').value, exSpeed = +$('exSpeed').value;
  setSetting('export.resolution', String(height)); setSetting('export.fps', fps); setSetting('export.speed', exSpeed);
  const r = $('exUseTrim').checked && trim ? trim : [0, model.duration];
  const path = await ask({ type: 'pickPath', ext: format === 'gif' ? 'gif' : format });
  if (!path) return;
  exporting = true; cancelFlag = false;
  $('exportGo').disabled = true; $('exportCancel').textContent = 'Cancel';
  $('exProgress').style.display = 'block';
  const bar = $('exBar'), label = $('exLabel');
  const started = performance.now();
  const progress = (p) => {
    bar.style.width = (p * 100).toFixed(1) + '%';
    const el = (performance.now() - started) / 1000;
    const left = p > 0.03 ? el / p - el : 0;
    label.textContent = `Rendering ${Math.round(p * 100)}%${left > 1 ? ` · about ${fmtTime(left * 1000)} left` : ''}`;
    vscode.postMessage({ type: 'progress', pct: p, label: `Exporting ${format.toUpperCase()} ${height}p` });
  };
  try {
    const exportModel = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    const out = await exportTape({ model: exportModel, theme: theme(), view: view(), format, height, fps, speed: exSpeed, range: r, onProgress: progress, cancelled: () => cancelFlag });
    label.textContent = 'Saving…';
    await sendFile(path, out.bytes);
    label.textContent = `Saved ✓ (${(out.bytes.length / 1048576).toFixed(1)} MB)`;
    vscode.postMessage({ type: 'exported', path, size: out.bytes.length });
  } catch (e) {
    label.textContent = e.message === 'cancelled' ? 'Cancelled.' : `Export failed: ${e.message}`;
    vscode.postMessage({ type: 'progress', pct: -1 });
  } finally {
    exporting = false;
    $('exportGo').disabled = false; $('exportCancel').textContent = 'Close';
    renderer.resetCamera();
  }
}

// request/response helper
let reqId = 0;
const waiting = new Map();
function ask(msg) {
  return new Promise((resolve) => { const id = ++reqId; waiting.set(id, resolve); vscode.postMessage(Object.assign({ id }, msg)); });
}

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
  const msg = e.data;
  if (msg.type === 'reply' && waiting.has(msg.id)) { waiting.get(msg.id)(msg.value); waiting.delete(msg.id); return; }
  if (msg.type === 'load') {
    tape = msg.tape; settings = msg.settings || {};
    model = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    trim = tape.trim && tape.trim[1] > tape.trim[0] ? tape.trim.slice() : null;
    t = trim ? trim[0] : 0;
    speed = +(settings['export.speed'] || 1);
    $('title').textContent = msg.name || 'Recording';
    $('meta').textContent = `${tape.files.length} file${tape.files.length === 1 ? '' : 's'} · ${fmtTime(model.duration)} · ${tape.kind === 'auto' ? 'auto-typed' : 'recorded'}`;
    initControls();
    paintTrim();
    fit();
    playing = !!msg.autoplay;
    updateButtons();
    if (msg.autoExport) openExport();
  }
  if (msg.type === 'settings') { Object.assign(settings, msg.settings); }
  if (msg.type === 'export') openExport();
});

window.addEventListener('resize', fit);
fit();
requestAnimationFrame(frame);
vscode.postMessage({ type: 'ready' });
