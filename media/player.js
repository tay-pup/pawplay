import { TapeModel, fmtTime } from './tape.js';
import { Renderer, THEMES, matchTheme } from './render.js';
import { exportTape, supportedFormats, estimate, frameSize } from './export.js';
import { bindChoice, setChoice, SPEEDS } from './ui.js';
import { LiveController, defaultScript, parseShowcase } from './live.js';
import { buildCards, drawIntro, drawOutro } from './cards.js';
import { SoundEditor } from './soundui.js';

const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
const send = (type, extra) => vscode.postMessage(Object.assign({ type }, extra || {}));
const canvas = $('view');
const ctx = canvas.getContext('2d', { alpha: false });
const renderer = new Renderer();

let model = null, tape = null, settings = {}, formats = null, folder = '', live = null, recName = '', interacting = false;
let activeTab = 'look', cardKind = 'intro', soundBase = '', soundEd = null;
let t = 0, playing = false, speed = 1, lastFrame = 0, trim = null, exporting = false, cancelFlag = false, scrubbing = false;
let ex = { format: 'video', res: '1080', fps: 60, speed: 1, part: 'all' };

const tall = () => settings['view.aspect'] === 'tall';
const themeOf = (id) => (id === 'match' || !THEMES[id] ? matchTheme(getComputedStyle(document.documentElement)) : THEMES[id]);
const theme = () => themeOf(settings['view.theme'] || 'match');
const liveSplit = () => 1 - (+settings['live.size'] || 45) / 100;
const view = () => ({ explorer: settings['view.explorer'] || 'auto', project: (tape && tape.root) || '', zoom: interacting ? 'off' : (settings['view.zoom'] || 'off'), liveSplit: liveSplit(), frame: settings['view.frame'] || 'window', fontSize: +settings['view.fontSize'] || 30, lineNumbers: settings['view.lineNumbers'] !== false, tabs: true, caption: (settings['view.title'] || '').trim(), formatMarkdown: settings['view.formatMarkdown'] !== false });
const total = () => model.duration + (live ? live.extra() : 0);
const range = () => (trim ? [trim[0], trim[1]] : [0, total()]);
// a value you just changed wins over a settings broadcast that was sent before your change landed
const recentEdits = new Map();
const set = (key, value) => { settings[key] = value; recentEdits.set(key, Date.now()); send('setting', { key, value }); };
function mergeSettings(incoming) {
  const now = Date.now();
  for (const k of Object.keys(incoming)) if (!(recentEdits.get(k) > now - 3000)) settings[k] = incoming[k];
  return settings;
}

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
  if (playing) { const sf = live ? live.slowFrom() : null; t += dt * 1000 * (sf != null && t >= sf ? Math.min(speed, 1) : speed); if (t >= b) { t = b; playing = false; paintPlay(); } }
  model.seek(t);
  if (activeTab === 'cards') { drawCardPreview(now); return; }
  const v = view();
  if (live) v.live = live.frameOpts(t);
  renderer.draw(ctx, canvas.width, canvas.height, model, theme(), v, dt, now);
  $('time').textContent = `${fmtTime(t - a)} / ${fmtTime(b - a)}`;
  if (!scrubbing) $('scrub').value = String(total() ? t / total() * 1000 : 0);
}

// the Cards tab shows the card itself, playing on a loop
function drawCardPreview(now) {
  const cards = cardsFor();
  const on = cardKind === 'intro' ? cards.intro : cards.outro;
  const info = on || (cardKind === 'intro' ? buildCards(settings, cardTape(), theme(), { 'cards.intro': true }).intro : buildCards(settings, cardTape(), theme(), { 'cards.outro': true }).outro);
  const sec = cardKind === 'intro' ? cards.introSeconds : cards.outroSeconds;
  const cycle = sec + 1.2;
  const p = Math.min(1, ((now / 1000) % cycle) / sec);
  const W = canvas.width, H = canvas.height;
  if (cardKind === 'intro') drawIntro(ctx, W, H, theme(), info, p, 1); else drawOutro(ctx, W, H, theme(), info, p, 1);
  if (!on) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(Math.min(W, H) / 16)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(cardKind === 'intro' ? 'Start card is off' : 'End card is off', W / 2, H / 2);
  }
}
const cardTape = () => Object.assign({}, tape, { name: recName });
const cardsFor = (overrides) => buildCards(settings, cardTape(), theme(), overrides);

// what the Sound tab lines clips up against: the finished video's length and its landmarks
function videoInfo() {
  if (!model) return null;
  const sp = +(settings['export.speed'] || speed);
  const est = estimate([0, total()], sp, 30, live ? live.slowFrom() : null, cardsFor());
  const marks = [];
  const c = cardsFor();
  if (c.intro) marks.push({ t: 0, label: 'Start card' });
  marks.push({ t: est.introEnd, label: 'Code' });
  if (est.typedUntil != null) marks.push({ t: est.typedUntil, label: live && live.kind() === 'terminal' ? 'Terminal' : 'Showcase' });
  if (c.outro) marks.push({ t: est.outroStart, label: 'End card' });
  return { seconds: est.seconds, marks, speedLabel: `${sp}×` };
}

// for tests and tooling: where things fall in the finished video
window.pawplayDebug = { videoInfo: () => videoInfo(), live: () => live, now: () => t };

function paintCards() {
  const g = (k, d) => (settings[k] === undefined ? d : settings[k]);
  setChoice($('cardPreview'), cardKind);
  $('introOpts').classList.toggle('hidden', cardKind !== 'intro');
  $('outroOpts').classList.toggle('hidden', cardKind !== 'outro');
  $('cIntro').checked = g('cards.intro', true) !== false;
  $('cOutro').checked = g('cards.outro', true) !== false;
  $('cChips').checked = g('cards.introChips', true) !== false;
  $('cLogo').checked = g('cards.outroLogo', true) !== false;
  for (const [id, k] of [['cIntroTitle', 'cards.introTitle'], ['cIntroSub', 'cards.introSubtitle'], ['cOutroTitle', 'cards.outroTitle'], ['cOutroSub', 'cards.outroSubtitle'], ['cCta', 'cards.outroCta'], ['cHandle', 'cards.handle']]) {
    if (document.activeElement !== $(id)) $(id).value = g(k, '');
  }
  $('cIntroSec').value = g('cards.introSeconds', 2.4); $('cIntroSecOut').textContent = `${(+$('cIntroSec').value).toFixed(1)} s`;
  $('cOutroSec').value = g('cards.outroSeconds', 2.8); $('cOutroSecOut').textContent = `${(+$('cOutroSec').value).toFixed(1)} s`;
  const st = g('cards.style', 'theme');
  document.querySelectorAll('#cStyle button').forEach((b) => b.classList.toggle('on', b.dataset.v === st));
  $('cCustom').classList.toggle('hidden', st !== 'custom');
  $('cColor1').value = g('cards.color1', '#1b1446'); $('cColor2').value = g('cards.color2', '#5a2ca0'); $('cAccent').value = g('cards.accent', '#21c7b4');
  setChoice($('cPattern'), g('cards.pattern', 'paws'));
  setChoice($('cAnim'), g('cards.animation', 'rise'));
}

function bindCards() {
  bindChoice($('cardPreview'), (v) => { cardKind = v; paintCards(); });
  const text = (id, k) => { $(id).oninput = (e) => set(k, e.target.value); };
  text('cIntroTitle', 'cards.introTitle'); text('cIntroSub', 'cards.introSubtitle');
  text('cOutroTitle', 'cards.outroTitle'); text('cOutroSub', 'cards.outroSubtitle'); text('cCta', 'cards.outroCta'); text('cHandle', 'cards.handle');
  $('cIntro').onchange = (e) => { set('cards.intro', e.target.checked); if (soundEd) soundEd.draw(); };
  $('cOutro').onchange = (e) => { set('cards.outro', e.target.checked); if (soundEd) soundEd.draw(); };
  $('cChips').onchange = (e) => set('cards.introChips', e.target.checked);
  $('cLogo').onchange = (e) => set('cards.outroLogo', e.target.checked);
  $('cIntroSec').oninput = (e) => { set('cards.introSeconds', +e.target.value); $('cIntroSecOut').textContent = `${(+e.target.value).toFixed(1)} s`; };
  $('cOutroSec').oninput = (e) => { set('cards.outroSeconds', +e.target.value); $('cOutroSecOut').textContent = `${(+e.target.value).toFixed(1)} s`; };
  document.querySelectorAll('#cStyle button').forEach((b) => { b.onclick = () => { set('cards.style', b.dataset.v); paintCards(); }; });
  $('cColor1').oninput = (e) => set('cards.color1', e.target.value);
  $('cColor2').oninput = (e) => set('cards.color2', e.target.value);
  $('cAccent').oninput = (e) => set('cards.accent', e.target.value);
  bindChoice($('cPattern'), (v) => set('cards.pattern', v));
  bindChoice($('cAnim'), (v) => set('cards.animation', v));
}

function paintPlay() {
  $('play').innerHTML = `<i class="codicon codicon-${playing ? 'debug-pause' : 'play'}"></i>`;
}
function togglePlay() {
  if (interacting) stopTrying();
  const [a, b] = range();
  if (!playing && t >= b - 1) { t = a; renderer.resetCamera(); }
  if (!playing && t < a) t = a;
  playing = !playing;
  paintPlay();
}

function paintTrim() {
  const band = $('trimband');
  $('clearTrim').classList.toggle('hidden', !trim);
  if (!trim || !total()) { band.style.display = 'none'; $('trimInfo').textContent = 'Whole recording'; return; }
  band.style.display = 'block';
  band.style.left = (trim[0] / total() * 100) + '%';
  band.style.width = ((trim[1] - trim[0]) / total() * 100) + '%';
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
  setChoice($('zoom'), settings['view.zoom'] || 'off');
  $('fontSize').value = settings['view.fontSize'] || 30; $('fontOut').textContent = $('fontSize').value + ' px';
  $('videoTitle').value = settings['view.title'] || '';
  $('lineNumbers').checked = settings['view.lineNumbers'] !== false;
  $('speed').innerHTML = SPEEDS.map((s) => `<option value="${s}">${s}x</option>`).join('');
  $('speed').value = String(speed);
  if (wired) return;
  wired = true;

  bindChoice($('aspect'), (v) => { set('view.aspect', v); renderer.resetCamera(); fit(); });
  bindChoice($('frame'), (v) => set('view.frame', v));
  bindChoice($('zoom'), (v) => { set('view.zoom', v); renderer.resetCamera(); });
  $('fontSize').oninput = (e) => { set('view.fontSize', +e.target.value); $('fontOut').textContent = e.target.value + ' px'; };
  $('videoTitle').oninput = (e) => set('view.title', e.target.value);
  $('lineNumbers').onchange = (e) => set('view.lineNumbers', e.target.checked);
  $('play').onclick = togglePlay;
  $('restart').onclick = () => { t = range()[0]; renderer.resetCamera(); playing = true; paintPlay(); };
  $('speed').onchange = (e) => { speed = +e.target.value; };
  $('scrub').oninput = (e) => { scrubbing = true; t = +e.target.value / 1000 * total(); if (trim) t = Math.min(Math.max(t, trim[0]), trim[1]); };
  $('scrub').onchange = () => { scrubbing = false; };
  $('markIn').onclick = () => setTrim([t, trim ? trim[1] : total()]);
  $('markOut').onclick = () => setTrim([trim ? trim[0] : 0, t]);
  $('clearTrim').onclick = () => setTrim(null);
  $('exportBtn').onclick = openExport;
  $('openSettings').onclick = () => send('openSettings');

  // tabs
  document.querySelectorAll('#tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('#tabs [data-tab]').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tabpage').forEach((pg) => pg.classList.toggle('hidden', pg.dataset.page !== b.dataset.tab));
    activeTab = b.dataset.tab;
    $('soundLane').classList.toggle('hidden', activeTab !== 'sound');
    if (activeTab === 'cards') { playing = false; paintPlay(); paintCards(); }
    if (activeTab === 'sound' && soundEd) requestAnimationFrame(() => soundEd.draw());
    fit();
  }));
  bindCards();
  // the sound track is laid out against the exported video, so it uses the export speed
  for (const v of SPEEDS) { const o = document.createElement('option'); o.value = v; o.textContent = `${v}×`; $('sndSpeed').appendChild(o); }
  $('sndSpeed').value = String(+(settings['export.speed'] || speed));
  $('sndSpeed').onchange = (e) => { set('export.speed', +e.target.value); soundEd.draw(); };
  soundEd = new SoundEditor({
    video: videoInfo,
    urlFor: (file) => `${soundBase}/${encodeURIComponent(file)}`,
    ask,
    save: (audio) => { tape.audio = audio; send('audio', { audio }); },
    status: (text) => { $('laneInfo').textContent = text; }
  });
  // live view
  bindChoice($('liveMode'), (v) => { set('live.mode', v); live.apply(settings); paintLive(); });
  bindChoice($('shell'), (v) => { set('live.shell', v); live.apply(settings); });
  $('liveSize').oninput = (e) => { set('live.size', +e.target.value); $('liveSizeOut').textContent = e.target.value + '%'; };
  $('termFont').oninput = (e) => { set('live.fontSize', +e.target.value); $('termFontOut').textContent = e.target.value + ' px'; live.apply(settings); };
  let saveTimer = null;
  const saveTerminal = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => send('terminal', { terminal: { script: $('script').value, inputs: $('inputs').value } }), 400); };
  $('script').oninput = () => { live.setScript($('script').value); paintLive(); saveTerminal(); };
  $('inputs').oninput = saveTerminal;
  $('runReal').onclick = runForReal;
  $('runJs').onchange = (e) => { set('live.runJs', e.target.checked); live.apply(settings); paintLive(); };
  $('tryPage').onclick = startTrying;
  bindChoice($('showMode'), (v) => { set('showcase.mode', v); live.apply(settings); paintLive(); });
  $('showSecs').oninput = (e) => { set('showcase.seconds', +e.target.value); $('showSecsOut').textContent = e.target.value + ' s'; live.apply(settings); };
  let showTimer = null;
  $('showScript').oninput = () => {
    live.setShowcase($('showScript').value);
    paintShowErrors();
    clearTimeout(showTimer); showTimer = setTimeout(() => send('showcase', { script: $('showScript').value }), 400);
  };
  $('tryDone').onclick = stopTrying;

  bindChoice($('exFormat'), (v) => { ex.format = v; set('export.format', v); paintExport(); });
  bindChoice($('exRes'), (v) => { ex.res = v; set('export.resolution', v); paintExport(); });
  bindChoice($('exFps'), (v) => { ex.fps = +v; set('export.fps', +v); paintExport(); });
  bindChoice($('exPart'), (v) => { ex.part = v; paintExport(); });
  $('exSpeed').innerHTML = SPEEDS.map((s) => `<option value="${s}">${s === 1 ? '1x (real time)' : s + 'x'}</option>`).join('');
  $('exSpeed').onchange = (e) => { ex.speed = +e.target.value; set('export.speed', ex.speed); paintExport(); };
  $('exChange').onclick = () => send('pickFolder');
  $('exIntro').onchange = (e) => { set('cards.intro', e.target.checked); paintExport(); };
  $('exOutro').onchange = (e) => { set('cards.outro', e.target.checked); paintExport(); };
  $('exIntroTitle').oninput = (e) => set('cards.introTitle', e.target.value);
  $('exHandle').oninput = (e) => set('cards.handle', e.target.value);
  $('exportGo').onclick = runExport;
  $('exportCancel').onclick = () => { if (exporting) cancelFlag = true; else $('exportDlg').close(); };
  $('exportX').onclick = () => { if (exporting) cancelFlag = true; else $('exportDlg').close(); };

  window.addEventListener('keydown', (e) => {
    // typing in a box (scripts, titles, inputs) is just typing, not shortcuts
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable || $('exportDlg').open) return;
    if (e.key === 'Escape' && interacting) { stopTrying(); return; }
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.key === 'ArrowRight') t = Math.min(range()[1], t + 5000 * Math.max(1, speed / 5));
    if (e.key === 'ArrowLeft') t = Math.max(range()[0], t - 5000 * Math.max(1, speed / 5));
    if (e.key === 'i') $('markIn').click();
    if (e.key === 'o') $('markOut').click();
  });
}

// ---------- live view ----------
function paintLive() {
  if (!live) return;
  const mode = settings['live.mode'] || 'auto';
  setChoice($('liveMode'), mode);
  setChoice($('shell'), settings['live.shell'] || 'bash');
  $('liveSize').value = +settings['live.size'] || 45; $('liveSizeOut').textContent = $('liveSize').value + '%';
  $('termFont').value = +settings['live.fontSize'] || 24; $('termFontOut').textContent = $('termFont').value + ' px';
  const html = live.hasHtml();
  const kind = live.kind();
  $('termOpts').classList.toggle('hidden', mode === 'off' || mode === 'browser' || (mode === 'auto' && html));
  $('browserOpts').classList.toggle('hidden', !(html && (mode === 'auto' || mode === 'browser')));
  $('runJs').checked = settings['live.runJs'] !== false;
  $('tryPage').disabled = !(settings['live.runJs'] !== false && kind === 'browser');
  $('liveHint').textContent = mode === 'off' ? 'Only the code is shown.'
    : kind === 'browser' ? (settings['live.runJs'] !== false ? 'Showing a live browser: the page builds as it\'s typed, and its JavaScript runs.' : 'Showing a live browser: the page builds as the HTML and CSS are typed.')
    : kind === 'terminal' ? (live.terminal.empty ? 'Showing an empty terminal. Click Run it for real, or write a script.' : 'The terminal runs the program once the code is finished.')
    : mode === 'browser' ? 'This recording has no HTML file, so there is nothing to preview.'
    : 'Nothing to show yet. Click Run it for real (or write a script) to add a terminal.';
  if (!$('script').value) $('script').placeholder = defaultScript(tape) || '$ your command\noutput';
  const sm = settings['showcase.mode'] || 'auto';
  setChoice($('showMode'), sm);
  $('showSecs').value = +settings['showcase.seconds'] || 8; $('showSecsOut').textContent = $('showSecs').value + ' s';
  $('showSecsRow').classList.toggle('hidden', sm !== 'auto');
  $('showScriptRow').classList.toggle('hidden', sm !== 'script');
  $('showHint').textContent = sm === 'off' ? 'The video ends with the code.'
    : sm === 'auto' ? 'After the code, the page goes full screen and Pawplay clicks through it.'
    : 'After the code, the page goes full screen and Pawplay plays your steps.';
  if (document.activeElement !== $('showScript')) $('showScript').value = tape.showcase || '';
  paintShowErrors();
}
function paintShowErrors() {
  const r = parseShowcase($('showScript').value);
  $('showErrors').textContent = r.errors ? `${r.errors} line${r.errors > 1 ? 's' : ''} not understood (skipped).` : '';
}

async function runForReal() {
  const btn = $('runReal'), status = $('runStatus');
  btn.disabled = true; status.className = 'small muted'; status.textContent = 'Running your code…';
  const files = model.files.map((f, i) => ({ name: f.name, text: (model.final && model.final[i]) || '' }));
  const inputs = $('inputs').value.split('\n').map((x) => x.trimEnd()).filter((x) => x.length);
  const r = await ask({ type: 'run', files, inputs });
  btn.disabled = false;
  if (!r || r.error) { status.className = 'small err'; status.textContent = (r && r.error) || 'Something went wrong running the code.'; return; }
  $('script').value = r.script;
  live.setScript(r.script);
  if ((settings['live.mode'] || 'auto') === 'off') { set('live.mode', 'auto'); live.apply(settings); }
  send('terminal', { terminal: { script: r.script, inputs: $('inputs').value } });
  status.className = 'small ok';
  status.textContent = '✓ Done. The terminal will play this after the code is typed.' + (r.warning ? ' ' + r.warning : '');
  paintLive();
}

// ---------- try the real page ----------
function startTrying() {
  if (!live || live.kind() !== 'browser') return;
  playing = false; paintPlay();
  interacting = true;
  renderer.zoom = null;
  // wait a frame so the unzoomed layout is drawn, then lay the live page over it
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const r = live.lastBrowserRect;
    if (!r) { interacting = false; return; }
    const box = canvas.getBoundingClientRect();
    const k = box.width / canvas.width;
    live.browser.onEscape = stopTrying;
    live.browser.showInteractive({ x: box.left + r.x * k, y: box.top + r.y * k, w: r.w * k, h: r.h * k });
    $('tryDone').classList.remove('hidden');
  }));
}
function stopTrying() {
  if (!interacting) return;
  interacting = false;
  live.browser.hideInteractive();
  $('tryDone').classList.add('hidden');
}
window.addEventListener('resize', () => { if (interacting) stopTrying(); });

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
  $('exIntro').checked = settings['cards.intro'] !== false;
  $('exOutro').checked = settings['cards.outro'] !== false;
  $('exIntroTitle').value = settings['cards.introTitle'] || '';
  $('exHandle').value = settings['cards.handle'] || '';
  $('exPart').querySelector('[data-v="clip"]').disabled = !trim;
  $('exProgress').classList.add('hidden'); $('exLabel').textContent = ''; $('exBar').style.width = '0'; $('exDone').textContent = '';
  $('exportGo').disabled = false; $('exportCancel').textContent = 'Close';
  paintExport();
  $('exportDlg').showModal();
}

function paintExport() {
  const isVideo = ex.format !== 'pawplay';
  $('exVideoOpts').classList.toggle('hidden', !isVideo);
  $('exCards').classList.toggle('hidden', !isVideo);
  $('exVideoNote').textContent = videoType() === 'webm' ? 'WebM (change in Settings)' : 'MP4, plays everywhere';
  $('exFolder').textContent = folder;
  if (!isVideo) { $('exEstimate').textContent = 'Saves the recording itself. Anyone with Pawplay can open and replay it.'; return; }
  const r = ex.part === 'clip' && trim ? trim : [0, total()];
  const fps = ex.format === 'gif' ? Math.min(ex.fps, 50) : ex.fps;
  const est = estimate(r, ex.speed, fps, live ? live.slowFrom() : null, cardsFor({ 'cards.intro': $('exIntro').checked, 'cards.outro': $('exOutro').checked }));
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
  let exportLive = null;
  $('exportGo').disabled = true; $('exportCancel').textContent = 'Cancel'; $('exDone').textContent = '';
  $('exProgress').classList.remove('hidden');
  const started = performance.now();
  const progress = (p, label) => {
    $('exBar').style.width = (p * 100).toFixed(1) + '%';
    if (label) { $('exLabel').textContent = label; return; }
    const el = (performance.now() - started) / 1000;
    const left = p > 0.03 ? el / p - el : 0;
    $('exLabel').textContent = `Making your ${fmt.toUpperCase()}… ${Math.round(p * 100)}%${left > 1 ? ` · about ${fmtTime(left * 1000)} left` : ''}`;
    send('progress', { pct: p, label: `Exporting ${fmt.toUpperCase()} ${ex.res}p${tall() ? ' vertical' : ''}` });
  };
  try {
    const exportModel = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    exportLive = new LiveController(tape, exportModel, settings);
    exportLive.setScript($('script').value);
    exportLive.setShowcase($('showScript').value);
    const r = ex.part === 'clip' && trim ? trim : [0, exportModel.duration + exportLive.extra()];
    const cards = cardsFor({ 'cards.intro': $('exIntro').checked, 'cards.outro': $('exOutro').checked, 'cards.introTitle': $('exIntroTitle').value, 'cards.handle': $('exHandle').value.trim() });
    const sound = fmt === 'gif' ? null : { data: soundEd.sound, urlFor: (file) => `${soundBase}/${encodeURIComponent(file)}` };
    const out = await exportTape({ cards, sound, live: exportLive, model: exportModel, theme: theme(), view: view(), format: fmt, height: ex.res, aspect: tall() ? 'tall' : 'wide', fps: ex.fps, speed: ex.speed, range: r, onProgress: progress, cancelled: () => cancelFlag });
    $('exLabel').textContent = 'Saving…';
    await sendFile(path, out.bytes);
    $('exLabel').textContent = '';
    $('exDone').textContent = `✓ Saved ${(out.bytes.length / 1048576).toFixed(1)} MB` + (out.note ? ` · ${out.note}` : '');
    send('exported', { path, size: out.bytes.length });
  } catch (e) {
    $('exLabel').textContent = e.message === 'cancelled' ? 'Cancelled.' : `Export failed: ${e.message}`;
    send('progress', { pct: -1 });
  } finally {
    if (exportLive) exportLive.browser.dispose();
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
    tape = m.tape; settings = m.settings || {}; folder = m.folder || ''; soundBase = m.soundBase || '';
    model = new TapeModel(tape, { maxIdle: settings.maxPauseMs ?? 1500 });
    live = new LiveController(tape, model, settings);
    $('script').value = (tape.terminal && tape.terminal.script) || '';
    $('inputs').value = (tape.terminal && tape.terminal.inputs) || '';
    trim = tape.trim && tape.trim[1] > tape.trim[0] ? tape.trim.slice() : null;
    t = trim ? trim[0] : 0;
    speed = +(settings['export.speed'] || 1);
    recName = m.name || '';
    $('title').textContent = m.name || 'Recording';
    $('meta').textContent = `${tape.files.length} file${tape.files.length === 1 ? '' : 's'} · ${fmtTime(model.duration)} · ${tape.kind === 'auto' ? 'auto-typed' : 'recorded'}`;
    initControls(); paintTrim(); paintLive(); fit();
    soundEd.load(tape.audio);
    $('sndSpeed').value = String(+(settings['export.speed'] || 1));
    playing = !!m.autoplay; paintPlay();
    if (m.autoExport) openExport();
  }
  if (m.type === 'settings') {
    const aspectChanged = m.settings['view.aspect'] !== settings['view.aspect'];
    mergeSettings(m.settings);
    if (!model) return;
    live.apply(settings); paintLive();
    setChoice($('themes'), settings['view.theme'] || 'match');
    setChoice($('aspect'), settings['view.aspect'] || 'wide');
    setChoice($('frame'), settings['view.frame'] || 'window');
    if (aspectChanged) { renderer.resetCamera(); fit(); }
    if (activeTab === 'cards') paintCards();
    if (document.activeElement !== $('sndSpeed')) $('sndSpeed').value = String(+(settings['export.speed'] || speed));
    soundEd.draw();
  }
  if (m.type === 'folder') { folder = m.folder; if ($('exportDlg').open) paintExport(); }
  if (m.type === 'export') openExport();
});

window.addEventListener('resize', fit);
requestAnimationFrame(frame);
send('ready');
