const vscode = acquireVsCodeApi();
const $ = (id) => document.getElementById(id);
let state = { settings: {}, library: [], rec: { active: false } };

const send = (type, extra) => vscode.postMessage(Object.assign({ type }, extra || {}));

function fmt(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function showValue(input) {
  const out = input.parentElement.querySelector('output');
  if (!out) return;
  const v = +input.value;
  if (input.hasAttribute('data-pct')) out.textContent = Math.round(v * 100) + '%';
  else if (input.hasAttribute('data-sec')) out.textContent = v === 0 ? 'never' : (v / 1000).toFixed(v % 1000 ? 2 : 0).replace(/\.?0+$/, '') + ' s';
  else if (input.dataset.key === 'auto.wordsPerMinute') out.textContent = v + ' wpm';
  else if (input.dataset.key === 'countdownSeconds') out.textContent = v ? v + ' s' : 'off';
  else out.textContent = v;
}

// bind every settings control
for (const el of document.querySelectorAll('[data-key]')) {
  const key = el.dataset.key;
  const ev = el.type === 'range' ? 'input' : 'change';
  el.addEventListener(ev, () => {
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'range' || el.hasAttribute('data-num')) value = +value;
    if (el.type === 'range') showValue(el);
    state.settings[key] = value;
    send('setting', { key, value });
  });
}

$('recStart').onclick = () => send('recStart');
$('recPause').onclick = () => send(state.rec.paused ? 'recResume' : 'recPause');
$('recStop').onclick = () => send('recStop');
$('recDiscard').onclick = () => send('recDiscard');
$('recScope').onchange = (e) => { send('setting', { key: 'record.scope', value: e.target.value }); if (e.target.value === 'picked' && !(state.picked || []).length) send('recPick'); };
$('recPick').onclick = () => send('recPick');
$('autoFile').onclick = () => send('autoFile');
$('autoSel').onclick = () => send('autoSelection');
$('autoPick').onclick = () => send('autoPick');
$('libImport').onclick = () => send('import');
$('libFolder').onclick = () => send('openFolder');

function render() {
  const s = state.settings;
  for (const el of document.querySelectorAll('[data-key]')) {
    const v = s[el.dataset.key];
    if (v === undefined) continue;
    if (el.type === 'checkbox') el.checked = !!v;
    else if (document.activeElement !== el) el.value = String(v);
    if (el.type === 'range') showValue(el);
  }
  $('recScope').value = s['record.scope'] || 'all';
  $('pickedRow').classList.toggle('hidden', (s['record.scope'] || 'all') !== 'picked');
  const picked = state.picked || [];
  $('pickedInfo').textContent = picked.length ? `${picked.length} file${picked.length === 1 ? '' : 's'}: ${picked.slice(0, 3).join(', ')}${picked.length > 3 ? '…' : ''}` : 'none chosen yet';

  // status
  const st = $('status');
  const r = state.rec;
  st.className = 'status ' + (r.active ? (r.paused ? 'paused' : 'rec') : state.busy ? 'busy' : 'idle');
  $('stText').textContent = r.active ? (r.paused ? 'Recording paused' : `Recording${r.files ? ` · ${r.files} file${r.files === 1 ? '' : 's'}` : ''}`) : state.busy ? state.busy.label : 'Ready';
  $('stTime').textContent = r.active ? fmt(r.elapsed) : state.busy && state.busy.pct >= 0 ? Math.round(state.busy.pct * 100) + '%' : '';
  $('stTrack').classList.toggle('hidden', !(state.busy && state.busy.pct >= 0));
  $('stBar').style.width = state.busy ? (state.busy.pct * 100).toFixed(1) + '%' : '0';

  $('recIdle').classList.toggle('hidden', r.active);
  $('recLive').classList.toggle('hidden', !r.active);
  $('recPause').innerHTML = r.paused ? '<i class="codicon codicon-debug-continue"></i> Resume' : '<i class="codicon codicon-debug-pause"></i> Pause';
  $('recScope').disabled = r.active;

  // library
  const ul = $('lib');
  ul.innerHTML = '';
  $('libCount').textContent = state.library.length ? state.library.length : '';
  if (!state.library.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No recordings yet. Hit Start recording or Auto-type.';
    ul.appendChild(li);
  }
  for (const item of state.library) {
    const li = document.createElement('li');
    li.title = 'Open in the player';
    li.innerHTML = `<i class="codicon ${item.kind === 'auto' ? 'codicon-sparkle' : 'codicon-device-camera-video'} kind"></i>
      <div class="info"><div class="name"></div><div class="sub"></div></div>
      <div class="acts">
        <button data-a="export" title="Export video, GIF or .pawplay"><i class="codicon codicon-export"></i></button>
        <button data-a="rename" title="Rename"><i class="codicon codicon-edit"></i></button>
        <button data-a="delete" title="Delete"><i class="codicon codicon-trash"></i></button>
      </div>`;
    li.querySelector('.name').textContent = item.name;
    li.querySelector('.sub').textContent = `${fmt(item.duration)} · ${item.files} · ${item.date}`;
    li.onclick = (e) => {
      const b = e.target.closest('button');
      send(b ? b.dataset.a : 'open', { id: item.id });
    };
    ul.appendChild(li);
  }
}

window.addEventListener('message', (e) => {
  const m = e.data;
  if (m.type === 'state') { state = Object.assign(state, m.state); render(); }
});
send('ready');
