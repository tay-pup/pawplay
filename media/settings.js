import { TapeModel } from './tape.js';
import { Renderer, THEMES, matchTheme } from './render.js';
import { PRESETS, matchPreset, bindChoice, setChoice, fmtSetting, SPEEDS } from './ui.js';
import { drawIntro, drawOutro, introInfo } from './cards.js';

const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
const send = (type, extra) => vscode.postMessage(Object.assign({ type }, extra || {}));
let settings = {};

const SAMPLE = `using System;

class Greeter
{
    static void Main()
    {
        // say hi to everyone
        string[] names = { "Tay", "Pawplay" };
        foreach (var name in names)
        {
            Console.WriteLine($"Hi, {name}!");
        }
    }
}
`;
const sampleTape = { files: [{ id: 0, name: 'Program.cs', languageId: 'csharp', initial: '' }], events: [{ t: 0, f: 0, c: [[0, 0, SAMPLE]], s: [SAMPLE.indexOf('");') + 3, SAMPLE.indexOf('");') + 3] }] };
const model = new TapeModel(sampleTape, {});
model.seek(10);

const themeOf = (id) => (id === 'match' || !THEMES[id] ? matchTheme(getComputedStyle(document.documentElement)) : THEMES[id]);
// a value you just changed wins over a settings broadcast that was sent before your change landed
const recentEdits = new Map();
const set = (key, value) => { settings[key] = value; recentEdits.set(key, Date.now()); send('setting', { key, value }); };
function mergeSettings(incoming) {
  const now = Date.now();
  for (const k of Object.keys(incoming)) if (!(recentEdits.get(k) > now - 3000)) settings[k] = incoming[k];
  return settings;
}

// ---------- theme tiles with tiny live previews ----------
const themeIds = ['match', ...Object.keys(THEMES)];
for (const id of themeIds) {
  const b = document.createElement('button');
  b.className = 'tile'; b.dataset.v = id;
  const c = document.createElement('canvas'); c.width = 320; c.height = 180;
  const label = document.createElement('b'); label.textContent = id === 'match' ? 'Match VS Code' : THEMES[id].label;
  b.append(c, label);
  $('themes').appendChild(b);
}
bindChoice($('themes'), (v) => { set('view.theme', v); drawPreview(); drawCards(); });

function drawThumbs() {
  $('themes').querySelectorAll('.tile').forEach((t) => {
    const c = t.querySelector('canvas');
    new Renderer().draw(c.getContext('2d'), c.width, c.height, model, themeOf(t.dataset.v), { frame: 'window', fontSize: 34, lineNumbers: true }, 0, 0);
  });
}

function drawPreview() {
  const tall = settings['view.aspect'] === 'tall';
  const c = $('preview');
  const H = tall ? 640 : 405, W = tall ? 360 : 720;
  c.width = W * 2; c.height = H * 2; c.style.width = W + 'px'; c.style.height = H + 'px';
  new Renderer().draw(c.getContext('2d'), c.width, c.height, model, themeOf(settings['view.theme'] || 'match'), {
    frame: settings['view.frame'] || 'window', fontSize: +settings['view.fontSize'] || 30, lineNumbers: settings['view.lineNumbers'] !== false, caption: (settings['view.title'] || '').trim()
  }, 0, 0);
}

// ---------- simple bindings ----------
bindChoice($('aspect'), (v) => { set('view.aspect', v); drawPreview(); });
bindChoice($('frame'), (v) => { set('view.frame', v); drawPreview(); });
$('fontSize').oninput = (e) => { set('view.fontSize', +e.target.value); $('fontOut').textContent = e.target.value + ' px'; drawPreview(); };
$('title').oninput = (e) => { set('view.title', e.target.value); drawPreview(); };
bindChoice($('format'), (v) => set('export.format', v));
bindChoice($('resolution'), (v) => set('export.resolution', v));
bindChoice($('fps'), (v) => set('export.fps', +v));
bindChoice($('videoType'), (v) => set('export.videoType', v));
bindChoice($('scope'), (v) => set('record.scope', v));
bindChoice($('playIn'), (v) => set('playIn', v));
bindChoice($('liveMode2'), (v) => set('live.mode', v));
bindChoice($('zoom'), (v) => set('view.zoom', v));
bindChoice($('explorer'), (v) => set('view.explorer', v));
bindChoice($('showMode2'), (v) => set('showcase.mode', v));
$('introTitle').oninput = (e) => { set('cards.introTitle', e.target.value); drawCards(); };
$('handle').oninput = (e) => { set('cards.handle', e.target.value); drawCards(); };
function drawCards() {
  const th = themeOf(settings['view.theme'] || 'match');
  for (const [id, fn] of [['introPreview', (c) => drawIntro(c.getContext('2d'), c.width, c.height, th, introInfo({ name: 'Guessing game', files: [{ name: 'Program.cs', languageId: 'csharp' }] }, settings), 1, 1)], ['outroPreview', (c) => drawOutro(c.getContext('2d'), c.width, c.height, th, (settings['cards.handle'] || '').trim(), 1, 1)]]) {
    const c = $(id); c.width = 640; c.height = 360; fn(c);
  }
}
bindChoice($('shell2'), (v) => set('live.shell', v));
SPEEDS.forEach((s) => { const o = document.createElement('option'); o.value = s; o.textContent = s === 1 ? '1x (real time)' : `${s}x`; $('speed').appendChild(o); });
$('speed').onchange = (e) => set('export.speed', +e.target.value);
$('changeFolder').onclick = () => send('pickFolder');
$('openFolder').onclick = () => send('openExports');
$('reset').onclick = () => send('reset');

for (const el of document.querySelectorAll('[data-key]')) {
  el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => {
    const v = el.type === 'checkbox' ? el.checked : +el.value;
    if (el.type === 'range') el.parentElement.querySelector('output').textContent = fmtSetting(el.dataset.fmt, v);
    set(el.dataset.key, v);
    if (el.dataset.key.startsWith('view.')) drawPreview();
    if (el.dataset.key.startsWith('auto.')) paintPresets();
  });
}
document.querySelectorAll('#presets2 [data-p]').forEach((b) => b.addEventListener('click', () => {
  Object.assign(settings, PRESETS[b.dataset.p]);
  send('settings', { values: PRESETS[b.dataset.p] });
  render();
}));
function paintPresets() {
  const p = matchPreset(settings);
  document.querySelectorAll('#presets2 [data-p]').forEach((el) => el.classList.toggle('on', el.dataset.p === p));
}

// nav highlight follows scrolling
const links = [...document.querySelectorAll('nav a')];
const observer = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
}, { rootMargin: '-20% 0px -70% 0px' });
document.querySelectorAll('main section').forEach((s) => observer.observe(s));

function render() {
  const s = settings;
  setChoice($('themes'), s['view.theme'] || 'match');
  setChoice($('aspect'), s['view.aspect'] || 'wide');
  setChoice($('frame'), s['view.frame'] || 'window');
  $('fontSize').value = s['view.fontSize'] || 30; $('fontOut').textContent = ($('fontSize').value) + ' px';
  if (document.activeElement !== $('title')) $('title').value = s['view.title'] || '';
  setChoice($('format'), s['export.format'] || 'video');
  setChoice($('resolution'), s['export.resolution'] || '1080');
  setChoice($('fps'), s['export.fps'] || 60);
  setChoice($('videoType'), s['export.videoType'] || 'mp4');
  setChoice($('scope'), s['record.scope'] || 'all');
  setChoice($('playIn'), s.playIn || 'player');
  setChoice($('liveMode2'), s['live.mode'] || 'auto');
  setChoice($('zoom'), s['view.zoom'] || 'off');
  setChoice($('explorer'), s['view.explorer'] || 'auto');
  setChoice($('showMode2'), s['showcase.mode'] || 'auto');
  if (document.activeElement !== $('introTitle')) $('introTitle').value = s['cards.introTitle'] || '';
  if (document.activeElement !== $('handle')) $('handle').value = s['cards.handle'] || '';
  drawCards();
  setChoice($('shell2'), s['live.shell'] || 'bash');
  $('speed').value = String(s['export.speed'] || 1);
  for (const el of document.querySelectorAll('[data-key]')) {
    const v = s[el.dataset.key];
    if (v === undefined) continue;
    if (el.type === 'checkbox') el.checked = !!v;
    else { el.value = v; const out = el.parentElement.querySelector('output'); if (out) out.textContent = fmtSetting(el.dataset.fmt, v); }
  }
  paintPresets();
  drawThumbs();
  drawPreview();
}

window.addEventListener('message', (e) => {
  const m = e.data;
  if (m.type === 'state') { settings = mergeSettings(m.settings); $('folder').textContent = m.folder; render(); }
  if (m.type === 'folder') $('folder').textContent = m.folder;
  if (m.type === 'scrollTo') document.getElementById(m.section)?.scrollIntoView({ behavior: 'smooth' });
});
send('ready');
