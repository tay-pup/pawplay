'use strict';
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { Recorder } = require('./recorder');
const { Player, fmt } = require('./player');
const { generate } = require('./generator');

const SPEEDS = [1, 2, 3, 5, 10, 25, 50, 100, 250];

let recorder, player, recItem, playItem, speedItem, stopItem, timer, storageDir, lastTape;

function cfg() { return vscode.workspace.getConfiguration('pawplay'); }

function activate(context) {
  recorder = new Recorder();
  player = new Player(updateUi);
  recorder.ignore = (doc) => player.owns(doc);

  const configured = cfg().get('recordingsFolder');
  storageDir = configured && configured.trim() ? configured.trim() : path.join(context.globalStorageUri.fsPath, 'recordings');
  fs.mkdirSync(storageDir, { recursive: true });

  recItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
  playItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 999);
  speedItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 998);
  stopItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 997);
  playItem.command = 'pawplay.pauseResume';
  speedItem.command = 'pawplay.changeSpeed';
  stopItem.command = 'pawplay.stop';
  stopItem.text = '$(debug-stop)';
  stopItem.tooltip = 'Stop the replay (Esc)';
  context.subscriptions.push(recItem, playItem, speedItem, stopItem);

  const reg = (id, fn) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  reg('pawplay.menu', menu);
  reg('pawplay.toggleRecording', toggleRecording);
  reg('pawplay.startRecording', () => { if (!recorder.active) toggleRecording(); });
  reg('pawplay.stopRecording', () => { if (recorder.active) toggleRecording(); });
  reg('pawplay.replayLast', replayLast);
  reg('pawplay.replayRecording', pickRecording);
  reg('pawplay.autoReplay', autoReplay);
  reg('pawplay.pauseResume', () => player.togglePause());
  reg('pawplay.stop', () => player.stop());
  reg('pawplay.changeSpeed', async () => { const s = await askSpeed(player.playing ? player.speed : undefined, true); if (s) player.setSpeed(s); });
  reg('pawplay.faster', () => player.setSpeed(step(player.speed, 1)));
  reg('pawplay.slower', () => player.setSpeed(step(player.speed, -1)));
  reg('pawplay.openRecordingsFolder', () => vscode.env.openExternal(vscode.Uri.file(storageDir)));

  updateUi();
}

function step(speed, dir) {
  const i = SPEEDS.findIndex((s) => s >= speed);
  const idx = i < 0 ? SPEEDS.length - 1 : i;
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, idx + dir))];
}

function updateUi() {
  vscode.commands.executeCommand('setContext', 'pawplay.playing', player.playing);
  vscode.commands.executeCommand('setContext', 'pawplay.recording', recorder.active);
  if (recorder.active) {
    recItem.text = `$(record) Rec ${fmt(recorder.elapsed())}`;
    recItem.tooltip = 'Pawplay is recording. Click to stop and save.';
    recItem.command = 'pawplay.toggleRecording';
    recItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  } else {
    recItem.text = '$(play-circle) Pawplay';
    recItem.tooltip = 'Record, replay or auto-type your code';
    recItem.command = 'pawplay.menu';
    recItem.backgroundColor = undefined;
  }
  if (!player.playing && !recorder.active && !cfg().get('showStatusBar', true)) recItem.hide(); else recItem.show();

  if (player.playing) {
    if (player.countdown) playItem.text = `$(watch) Starting in ${player.countdown}…`;
    else playItem.text = `${player.paused ? '$(debug-start) Paused' : '$(debug-pause)'} ${player.progress()}`;
    playItem.tooltip = player.paused ? 'Resume' : 'Pause';
    speedItem.text = `$(dashboard) ${player.speed}x`;
    speedItem.tooltip = 'Change replay speed';
    playItem.show(); speedItem.show(); stopItem.show();
  } else {
    playItem.hide(); speedItem.hide(); stopItem.hide();
  }
}

async function menu() {
  const items = [
    recorder.active
      ? { label: '$(debug-stop) Stop recording', id: 'rec' }
      : { label: '$(record) Start recording', description: 'Capture everything you type from now on', id: 'rec' },
    { label: '$(history) Replay last recording', id: 'last' },
    { label: '$(list-unordered) Replay a recording…', id: 'pick' },
    { label: '$(sparkle) Auto-replay this file', description: 'Fake a human typing the current file', id: 'auto' },
    { label: '$(folder-opened) Open recordings folder', id: 'folder' }
  ];
  const pick = await vscode.window.showQuickPick(items, { title: 'Pawplay' });
  if (!pick) return;
  ({ rec: toggleRecording, last: replayLast, pick: pickRecording, auto: () => autoReplay(), folder: () => vscode.commands.executeCommand('pawplay.openRecordingsFolder') })[pick.id]();
}

function toggleRecording() {
  if (player.playing) { vscode.window.showWarningMessage('Pawplay: stop the replay before recording.'); return; }
  if (!recorder.active) {
    recorder.start();
    timer = setInterval(updateUi, 1000);
    updateUi();
    return;
  }
  clearInterval(timer);
  const tape = recorder.stop();
  updateUi();
  if (!tape.events.length || !tape.events.some((e) => e.c)) {
    vscode.window.showInformationMessage('Pawplay: nothing was typed, so nothing was saved.');
    return;
  }
  const file = path.join(storageDir, `${tape.created.replace(/[:.]/g, '-').replace('T', '_').slice(0, 19)}.pawplay.json`);
  fs.writeFileSync(file, JSON.stringify(tape));
  lastTape = file;
  const edits = tape.events.filter((e) => e.c).length;
  vscode.window
    .showInformationMessage(`Pawplay: saved ${fmt(tape.duration)} of coding (${edits} edits, ${tape.files.length} file${tape.files.length === 1 ? '' : 's'}).`, 'Replay now', 'Show file')
    .then((a) => {
      if (a === 'Replay now') playTape(tape, 'recording');
      if (a === 'Show file') vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(file));
    });
}

function listRecordings() {
  try {
    return fs.readdirSync(storageDir)
      .filter((f) => f.endsWith('.pawplay.json'))
      .map((f) => ({ file: path.join(storageDir, f), mtime: fs.statSync(path.join(storageDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch (_) { return []; }
}

function loadTape(file) {
  const tape = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!tape || !Array.isArray(tape.events) || !Array.isArray(tape.files)) throw new Error('This is not a Pawplay recording.');
  return tape;
}

async function replayLast() {
  const file = lastTape && fs.existsSync(lastTape) ? lastTape : (listRecordings()[0] || {}).file;
  if (!file) { vscode.window.showInformationMessage('Pawplay: no recordings yet. Start one from the status bar.'); return; }
  try { await playTape(loadTape(file), 'recording'); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); }
}

async function pickRecording() {
  const recs = listRecordings();
  const qp = vscode.window.createQuickPick();
  qp.title = 'Replay a recording';
  qp.placeholder = recs.length ? 'Pick a recording' : 'No recordings yet';
  const del = { iconPath: new vscode.ThemeIcon('trash'), tooltip: 'Delete' };
  const exp = { iconPath: new vscode.ThemeIcon('save-as'), tooltip: 'Save a copy…' };
  const items = recs.map((r) => {
    let detail = '';
    try {
      const t = loadTape(r.file);
      detail = `${fmt(t.duration || 0)} · ${t.files.map((f) => f.name).join(', ')}`;
    } catch (_) { detail = 'unreadable'; }
    return { label: new Date(r.mtime).toLocaleString(), detail, file: r.file, buttons: [exp, del] };
  });
  items.push({ label: '$(folder-opened) Open a .pawplay.json file…', file: null, alwaysShow: true });
  qp.items = items;
  qp.onDidTriggerItemButton(async (e) => {
    if (e.button === del) {
      fs.unlinkSync(e.item.file);
      qp.items = qp.items.filter((i) => i !== e.item);
    } else {
      const dest = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(path.basename(e.item.file)), filters: { 'Pawplay recording': ['json'] } });
      if (dest) fs.copyFileSync(e.item.file, dest.fsPath);
    }
  });
  qp.onDidAccept(async () => {
    const item = qp.selectedItems[0];
    qp.hide();
    if (!item) return;
    let file = item.file;
    if (!file) {
      const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { 'Pawplay recording': ['json'] } });
      if (!picked) return;
      file = picked[0].fsPath;
    }
    try { await playTape(loadTape(file), 'recording'); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); }
  });
  qp.onDidHide(() => qp.dispose());
  qp.show();
}

async function autoReplay(uri, uris) {
  let targets = [];
  if (Array.isArray(uris) && uris.length) targets = uris;
  else if (uri instanceof vscode.Uri) targets = [uri];
  else if (vscode.window.activeTextEditor) targets = [vscode.window.activeTextEditor.document.uri];
  if (!targets.length) { vscode.window.showInformationMessage('Pawplay: open a file to auto-replay it.'); return; }

  const c = cfg();
  const files = [];
  const events = [];
  let offset = 0;
  for (const u of targets) {
    let doc;
    try { doc = await vscode.workspace.openTextDocument(u); } catch (_) { continue; }
    if (player.owns(doc)) continue;
    const id = files.length;
    files.push({ id, name: path.basename(doc.uri.fsPath || doc.uri.path) || `file${id}.txt`, languageId: doc.languageId, eol: 'lf', initial: '' });
    let evs;
    try {
      evs = generate(doc.getText(), {
        seed: c.get('auto.randomSeed', true) ? Math.floor(Math.random() * 1e9) : 42,
        wpm: c.get('auto.wordsPerMinute', 75),
        typoRate: c.get('auto.typos', 0.04),
        mistakeRate: c.get('auto.fixMistakes', 0.12),
        autocomplete: c.get('auto.autocomplete', 0.7),
        nonLinear: c.get('auto.hopAround', 0.35)
      });
    } catch (e) {
      vscode.window.showErrorMessage(`Pawplay could not auto-replay ${files[id].name}: ${e.message}`);
      return;
    }
    for (const ev of evs) events.push(Object.assign({}, ev, { f: id, t: ev.t + offset }));
    offset = (events.length ? events[events.length - 1].t : offset) + 1500;
  }
  if (!events.length) { vscode.window.showInformationMessage('Pawplay: there is nothing to type in that file.'); return; }
  await playTape({ version: 1, kind: 'auto', files, events, duration: events[events.length - 1].t }, 'auto');
}

async function askSpeed(current, live) {
  const def = current || cfg().get('defaultSpeed', 1);
  const items = SPEEDS.map((s) => ({ label: `${s}x`, value: s, description: s === def ? 'current' : undefined }));
  items.push({ label: 'Custom…', value: 0 });
  const pick = await vscode.window.showQuickPick(items, { title: live ? 'Change replay speed' : 'Replay speed', placeHolder: 'How fast should it play? (1x is real time)' });
  if (!pick) return undefined;
  if (pick.value) return pick.value;
  const typed = await vscode.window.showInputBox({ prompt: 'Speed between 0.25 and 250', value: String(def), validateInput: (v) => (+v >= 0.25 && +v <= 250 ? null : 'Enter a number from 0.25 to 250') });
  return typed ? +typed : undefined;
}

async function playTape(tape, kind) {
  if (player.playing) { vscode.window.showWarningMessage('Pawplay: a replay is already running.'); return; }
  if (recorder.active) { vscode.window.showWarningMessage('Pawplay: stop recording before replaying.'); return; }
  const c = cfg();
  const speed = c.get('askSpeedBeforeReplay', true) ? await askSpeed() : c.get('defaultSpeed', 1);
  if (!speed) return;
  const result = await player.play(tape, {
    speed,
    countdown: c.get('countdownSeconds', 3),
    maxIdle: kind === 'auto' ? 0 : c.get('maxPauseMs', 1500)
  });
  if (result.interrupted) vscode.window.showWarningMessage('Pawplay stopped because the replay file was edited by hand.');
  else if (result.finished) {
    vscode.window.showInformationMessage('Pawplay: replay finished.', 'Play again').then((a) => { if (a) playTape(tape, kind); });
  }
}

function deactivate() {
  if (recorder && recorder.active) {
    const tape = recorder.stop();
    if (tape && tape.events.some((e) => e.c)) {
      try { fs.writeFileSync(path.join(storageDir, `${Date.now()}.pawplay.json`), JSON.stringify(tape)); } catch (_) { /* ignore */ }
    }
  }
  if (player) player.stop();
}

module.exports = { activate, deactivate };
