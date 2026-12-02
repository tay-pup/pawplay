import { PRESETS, matchPreset, bindChoice, setChoice, fmtTime } from './ui.js';

const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
const send = (type, extra) => vscode.postMessage(Object.assign({ type }, extra || {}));
let state = { settings: {}, library: [], rec: { active: false }, picked: [] };

const PRESET_NOTES = { careful: 'Slow and tidy', natural: 'Like a normal person', messy: 'Lots of typos and fixes', speedy: 'Fast and confident' };

$('recStart').onclick = () => send('recStart');
$('recPause').onclick = () => send(state.rec.paused ? 'recResume' : 'recPause');
$('recStop').onclick = () => send('recStop');
$('recDiscard').onclick = () => send('recDiscard');
$('recPick').onclick = () => send('recPick');
bindChoice($('scope'), (v) => { send('setting', { key: 'record.scope', value: v }); if (v === 'picked' && !state.picked.length) send('recPick'); });
$('autoFile').onclick = () => send('autoFile');
$('autoSel').onclick = () => send('autoSelection');
$('autoPick').onclick = () => send('autoPick');
$('autoFolder').onclick = () => send('autoFolder');
document.querySelectorAll('#presets [data-p]').forEach((b) => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.p];
  Object.assign(state.settings, p);
  send('settings', { values: p });
  render();
}));
$('tuneStyle').onclick = () => send('openSettings', { section: 'typing' });
$('libImport').onclick = () => send('import');
$('openSettings').onclick = () => send('openSettings');
$('openExports').onclick = () => send('openExports');

function render() {
  const s = state.settings, r = state.rec;
  // record card
  $('recIdle').classList.toggle('hidden', r.active);
  $('recLive').classList.toggle('hidden', !r.active);
  const scope = s['record.scope'] || 'all';
  setChoice($('scope'), scope);
  $('pickedRow').classList.toggle('hidden', scope !== 'picked');
  $('pickedInfo').textContent = state.picked.length ? state.picked.slice(0, 2).join(', ') + (state.picked.length > 2 ? ` +${state.picked.length - 2}` : '') : 'No files chosen';
  if (r.active) {
    document.querySelector('.live').classList.toggle('paused', !!r.paused);
    $('recState').textContent = r.paused ? 'Paused' : 'Recording';
    $('recTime').textContent = fmtTime(r.elapsed);
    $('recFiles').textContent = r.files ? `${r.files} file${r.files === 1 ? '' : 's'} so far` : 'Start typing…';
    $('recPause').innerHTML = r.paused ? '<i class="codicon codicon-debug-continue"></i> Resume' : '<i class="codicon codicon-debug-pause"></i> Pause';
  }
  // progress
  const b = state.busy;
  $('busy').classList.toggle('hidden', !b);
  if (b) { $('busyLabel').textContent = b.label; $('busyPct').textContent = Math.round(b.pct * 100) + '%'; $('busyBar').style.width = (b.pct * 100).toFixed(1) + '%'; }
  // presets
  const p = matchPreset(s);
  document.querySelectorAll('#presets [data-p]').forEach((el) => el.classList.toggle('on', el.dataset.p === p));
  $('presetNote').textContent = p ? PRESET_NOTES[p] : 'Custom style';
  // library
  const ul = $('lib');
  ul.innerHTML = '';
  $('libCount').textContent = state.library.length ? `· ${state.library.length}` : '';
  if (!state.library.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nothing yet. Press Record or Auto-type to make your first one.';
    ul.appendChild(li);
  }
  for (const item of state.library) {
    const li = document.createElement('li');
    li.tabIndex = 0;
    li.title = 'Open in the player';
    li.innerHTML = `<div class="ico ${item.kind === 'auto' ? 'auto' : 'rec'}"><i class="codicon ${item.kind === 'auto' ? 'codicon-sparkle' : 'codicon-record'}"></i></div>
      <div class="info"><div class="name"></div><div class="sub"></div></div>
      <div class="acts">
        <button class="btn ghost" data-a="export" title="Export"><i class="codicon codicon-export"></i></button>
        <button class="btn ghost" data-a="rename" title="Rename"><i class="codicon codicon-edit"></i></button>
        <button class="btn ghost" data-a="delete" title="Delete"><i class="codicon codicon-trash"></i></button>
      </div>`;
    li.querySelector('.name').textContent = item.name;
    li.querySelector('.sub').textContent = `${fmtTime(item.duration)} · ${item.files} · ${item.date}`;
    li.onclick = (e) => { const btn = e.target.closest('button'); send(btn ? btn.dataset.a : 'open', { id: item.id }); };
    li.onkeydown = (e) => { if (e.key === 'Enter') send('open', { id: item.id }); };
    ul.appendChild(li);
  }
}

window.addEventListener('message', (e) => { if (e.data.type === 'state') { state = Object.assign(state, e.data.state); render(); } });
send('ready');
