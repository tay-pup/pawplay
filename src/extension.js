'use strict';
const vscode = require('vscode');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const { Recorder } = require('./recorder');
const { Player, fmt } = require('./player');
const { generate, generateInsertion } = require('./generator');
const { scanFolder, languageFor } = require('./folder');
const { Library, validate } = require('./library');
const { playerHtml, sidebarHtml, settingsHtml } = require('./webviews');
const { runProject } = require('./runner');

const SPEEDS = [1, 2, 3, 5, 10, 25, 50, 100, 250];
const SETTING_KEYS = [
  'playIn', 'maxPauseMs', 'countdownSeconds', 'defaultSpeed', 'askSpeedBeforeReplay',
  'record.scope', 'record.cursor', 'record.openPlayerAfter',
  'auto.wordsPerMinute', 'auto.typos', 'auto.fixMistakes', 'auto.autocomplete', 'auto.hopAround', 'auto.randomSeed', 'view.explorer',
  'export.format', 'export.videoType', 'export.resolution', 'export.fps', 'export.speed', 'export.askWhere', 'export.folder',
  'view.theme', 'view.aspect', 'view.title', 'view.frame', 'view.fontSize', 'view.lineNumbers', 'view.formatMarkdown',
  'live.mode', 'live.shell', 'live.size', 'live.fontSize', 'live.runJs',
  'view.zoom', 'showcase.mode', 'showcase.seconds', 'cards.intro', 'cards.introTitle', 'cards.outro', 'cards.handle',
  'cards.introSubtitle', 'cards.introChips', 'cards.introSeconds', 'cards.outroTitle', 'cards.outroSubtitle', 'cards.outroCta', 'cards.outroLogo', 'cards.outroSeconds',
  'cards.style', 'cards.color1', 'cards.color2', 'cards.accent', 'cards.pattern', 'cards.animation'
];

let ctx, recorder, editorPlayer, library, sidebar, recItem, playItem, speedItem, stopItem, timer;
let busy = null; // { label, pct }
const panels = new Map(); // library id -> panel
let settingsPanel = null;

// where exported videos go: the user's choice, or Videos/Pawplay in their home folder
function exportFolder() {
  const chosen = (cfg().get('export.folder') || '').trim();
  const dir = chosen || path.join(os.homedir(), fs.existsSync(path.join(os.homedir(), 'Videos')) ? 'Videos' : '', 'Pawplay');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* reported when saving */ }
  return dir;
}
function prettyPath(p) { const h = os.homedir(); return p.startsWith(h) ? '~' + p.slice(h.length) : p; }
function broadcast(msg) {
  for (const p of panels.values()) p.webview.postMessage(msg);
  if (settingsPanel) settingsPanel.webview.postMessage(msg);
  for (const p of fileEditors) p.webview.postMessage(msg);
}
const fileEditors = new Set();

async function pickExportFolder() {
  const uris = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, defaultUri: vscode.Uri.file(exportFolder()), openLabel: 'Save videos here' });
  if (!uris) return;
  await cfg().update('export.folder', uris[0].fsPath, vscode.ConfigurationTarget.Global);
  broadcast({ type: 'folder', folder: prettyPath(exportFolder()) });
}

function uniquePath(dir, base, ext) {
  let p = path.join(dir, `${base}.${ext}`), n = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${base} (${n++}).${ext}`);
  return p;
}

async function migrateSettings() {
  const c = cfg();
  const f = c.get('export.format');
  if (f === 'webm' || f === 'mp4') {
    await c.update('export.format', 'video', vscode.ConfigurationTarget.Global);
    await c.update('export.videoType', f, vscode.ConfigurationTarget.Global);
  }
}

function openSettings(section) {
  if (settingsPanel) { settingsPanel.reveal(); if (section) settingsPanel.webview.postMessage({ type: 'scrollTo', section }); return; }
  settingsPanel = vscode.window.createWebviewPanel('pawplay.settings', 'Pawplay Settings', vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'media')] });
  settingsPanel.iconPath = vscode.Uri.joinPath(ctx.extensionUri, 'assets', 'icon.png');
  settingsPanel.webview.html = settingsHtml(settingsPanel.webview, ctx.extensionUri);
  settingsPanel.onDidDispose(() => { settingsPanel = null; });
  settingsPanel.webview.onDidReceiveMessage(async (m) => {
    try {
      switch (m.type) {
        case 'ready':
          settingsPanel.webview.postMessage({ type: 'state', settings: settingsSnapshot(), folder: prettyPath(exportFolder()) });
          if (section) settingsPanel.webview.postMessage({ type: 'scrollTo', section });
          break;
        case 'setting': await saveSetting(m.key, m.value); break;
        case 'settings': for (const [k, v] of Object.entries(m.values)) saveSetting(k, v); await settingQueue; break;
        case 'pickFolder': await pickExportFolder(); break;
        case 'openExports': vscode.env.openExternal(vscode.Uri.file(exportFolder())); break;
        case 'reset': {
          const a = await vscode.window.showWarningMessage('Reset all Pawplay settings to their defaults?', { modal: true }, 'Reset');
          if (!a) break;
          for (const k of SETTING_KEYS) saveSetting(k, undefined);
          await settingQueue;
          settingsPanel.webview.postMessage({ type: 'state', settings: settingsSnapshot(), folder: prettyPath(exportFolder()) });
          break;
        }
      }
    } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); }
  });
}

const cfg = () => vscode.workspace.getConfiguration('pawplay');
function settingsSnapshot() { const c = cfg(); const o = {}; for (const k of SETTING_KEYS) o[k] = c.get(k); return o; }

function activate(context) {
  ctx = context;
  recorder = new Recorder();
  editorPlayer = new Player(updateUi);
  recorder.ignore = (doc) => editorPlayer.owns(doc);

  const configured = (cfg().get('recordingsFolder') || '').trim();
  library = new Library(configured || path.join(context.globalStorageUri.fsPath, 'recordings'));

  // sidebar
  sidebar = new SidebarProvider();
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('pawplay.sidebar', sidebar, { webviewOptions: { retainContextWhenHidden: true } }));
  // .pawplay files open straight into the player
  context.subscriptions.push(vscode.window.registerCustomEditorProvider('pawplay.player', new PawplayFileEditor(), { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false }));

  // status bar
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
  reg('pawplay.menu', () => vscode.commands.executeCommand('workbench.view.extension.pawplay'));
  reg('pawplay.toggleRecording', () => (recorder.active ? stopRecording() : startRecording()));
  reg('pawplay.startRecording', () => startRecording());
  reg('pawplay.stopRecording', () => stopRecording());
  reg('pawplay.pauseRecording', () => { recorder.paused ? recorder.resume() : recorder.pause(); refresh(); });
  reg('pawplay.replayLast', () => { const first = library.list(cfg().get('maxPauseMs')).find(Boolean); if (first) openItem(first.id); else vscode.window.showInformationMessage('Pawplay: no recordings yet.'); });
  reg('pawplay.replayRecording', () => vscode.commands.executeCommand('workbench.view.extension.pawplay'));
  reg('pawplay.autoReplay', (uri, uris) => autoType(uri, uris));
  reg('pawplay.autoReplaySelection', () => autoTypeSelection());
  reg('pawplay.autoTypeFolder', (uri) => autoTypeFolder(uri instanceof vscode.Uri ? uri : undefined));
  reg('pawplay.pauseResume', () => editorPlayer.togglePause());
  reg('pawplay.stop', () => editorPlayer.stop());
  reg('pawplay.changeSpeed', async () => { const s = await askSpeed(editorPlayer.playing ? editorPlayer.speed : undefined, true); if (s) editorPlayer.setSpeed(s); });
  reg('pawplay.faster', () => editorPlayer.setSpeed(step(editorPlayer.speed, 1)));
  reg('pawplay.slower', () => editorPlayer.setSpeed(step(editorPlayer.speed, -1)));
  reg('pawplay.openRecordingsFolder', () => vscode.env.openExternal(vscode.Uri.file(library.dir)));
  reg('pawplay.importRecording', () => importRecording());

  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((e) => {
    if (e.affectsConfiguration('pawplay')) {
      sidebar.post();
      broadcast({ type: 'settings', settings: settingsSnapshot() });
    }
  }));
  reg('pawplay.openSettings', () => openSettings());
  migrateSettings();
  updateUi();
}

// ---------- recording ----------

function startRecording() {
  if (editorPlayer.playing) { vscode.window.showWarningMessage('Pawplay: stop the replay before recording.'); return; }
  if (recorder.active) return;
  const scope = cfg().get('record.scope', 'all');
  let picked = [];
  if (scope === 'active') {
    const ed = vscode.window.activeTextEditor;
    if (!ed) { vscode.window.showWarningMessage('Pawplay: open the file you want to record first.'); return; }
    picked = [ed.document.uri.toString()];
  } else if (scope === 'picked') {
    picked = ctx.workspaceState.get('pawplay.picked', []);
    if (!picked.length) { vscode.window.showWarningMessage('Pawplay: choose the files to record first.'); pickRecordFiles(); return; }
  }
  recorder.start({ scope, picked, cursor: cfg().get('record.cursor', true) });
  timer = setInterval(refresh, 1000);
  refresh();
}

async function stopRecording(discard) {
  if (!recorder.active) return;
  clearInterval(timer);
  const tape = recorder.stop();
  refresh();
  if (discard) { vscode.window.showInformationMessage('Pawplay: recording discarded.'); return; }
  if (!tape.events.some((e) => e.c)) { vscode.window.showInformationMessage('Pawplay: nothing was typed, so nothing was saved.'); return; }
  const id = library.save(tape);
  refresh();
  if (cfg().get('record.openPlayerAfter', true)) openItem(id);
  else vscode.window.showInformationMessage(`Pawplay: saved ${fmt(tape.duration)} of coding.`, 'Open player').then((a) => { if (a) openItem(id); });
}

async function pickRecordFiles() {
  const uris = await vscode.window.showOpenDialog({ canSelectMany: true, openLabel: 'Record these files', defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri });
  if (!uris) return;
  await ctx.workspaceState.update('pawplay.picked', uris.map((u) => u.toString()));
  await cfg().update('record.scope', 'picked', vscode.ConfigurationTarget.Global);
  refresh();
}

// ---------- auto-type ----------

function autoOpts() {
  const c = cfg();
  return {
    seed: c.get('auto.randomSeed', true) ? Math.floor(Math.random() * 1e9) : 42,
    wpm: c.get('auto.wordsPerMinute', 75),
    typoRate: c.get('auto.typos', 0.04),
    mistakeRate: c.get('auto.fixMistakes', 0.12),
    autocomplete: c.get('auto.autocomplete', 0.7),
    nonLinear: c.get('auto.hopAround', 0.35)
  };
}

async function autoType(uri, uris) {
  let targets = [];
  if (Array.isArray(uris) && uris.length) targets = uris;
  else if (uri instanceof vscode.Uri) targets = [uri];
  else if (vscode.window.activeTextEditor) targets = [vscode.window.activeTextEditor.document.uri];
  if (!targets.length) { vscode.window.showInformationMessage('Pawplay: open a file to auto-type it.'); return; }
  if (targets.length === 1 && targets[0].scheme === 'file') {
    try { if (fs.statSync(targets[0].fsPath).isDirectory()) return autoTypeFolder(targets[0]); } catch (_) {}
  }
  const files = [], events = [];
  let offset = 0;
  for (const u of targets) {
    let doc;
    try { doc = await vscode.workspace.openTextDocument(u); } catch (_) { continue; }
    if (editorPlayer.owns(doc) || !doc.getText().trim()) continue;
    const id = files.length;
    files.push({ id, name: path.basename(doc.uri.fsPath || doc.uri.path) || `file${id}.txt`, languageId: doc.languageId, eol: 'lf', initial: '' });
    let evs;
    try { evs = generate(doc.getText(), autoOpts()); } catch (e) { vscode.window.showErrorMessage(`Pawplay could not auto-type ${files[id].name}: ${e.message}`); return; }
    for (const ev of evs) events.push(Object.assign({}, ev, { f: id, t: ev.t + offset }));
    offset = (events.length ? events[events.length - 1].t : offset) + 1500;
  }
  if (!events.length) { vscode.window.showInformationMessage('Pawplay: there is nothing to type in that file.'); return; }
  finishAuto({ version: 1, kind: 'auto', files, events, duration: events[events.length - 1].t });
}

// ---------- auto-type a whole folder ----------
async function autoTypeFolder(folderUri) {
  if (!folderUri) {
    const picked = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: 'Type this folder', defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri });
    if (!picked || !picked.length) return;
    folderUri = picked[0];
  }
  const root = folderUri.fsPath;
  const rootName = path.basename(root) || 'project';
  const { keep, skipped } = scanFolder(root);
  if (!keep.length) { vscode.window.showInformationMessage(`Pawplay: there are no code files to type in ${rootName}.`); return; }
  const kb = (n) => (n < 1024 ? `${n} B` : `${Math.round(n / 1024)} KB`);
  const items = keep.map((f) => ({ label: f.path, description: kb(f.size), picked: true, file: f }));
  const skippedNote = skipped.length ? ` · skipping ${skipped.length} (${[...new Set(skipped.map((x) => x.why))].join(', ')})` : '';
  const chosen = await vscode.window.showQuickPick(items, {
    canPickMany: true,
    title: `Pawplay: type ${rootName}`,
    placeHolder: `${keep.length} files, typed top to bottom${skippedNote}. Untick any you want to leave out.`
  });
  if (!chosen || !chosen.length) return;
  const opts = autoOpts();
  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Pawplay: typing ${rootName}`, cancellable: true }, async (progress, token) => {
    const files = [], events = [];
    let offset = 0;
    for (let i = 0; i < chosen.length; i++) {
      if (token.isCancellationRequested) return null;
      const f = chosen[i].file;
      progress.report({ message: `${i + 1}/${chosen.length} ${f.path}`, increment: 100 / chosen.length });
      await new Promise((r) => setImmediate(r));
      const id = files.length;
      const text = f.text.replace(/\r\n/g, '\n');
      let evs;
      try { evs = generate(text, Object.assign({}, opts, { seed: opts.seed + i * 7919 })); } catch (e) { vscode.window.showWarningMessage(`Pawplay skipped ${f.path}: ${e.message}`); continue; }
      if (!evs.length) continue;
      files.push({ id, name: f.path, languageId: languageFor(f.path), eol: 'lf', initial: '' });
      for (const ev of evs) events.push(Object.assign({}, ev, { f: id, t: ev.t + offset }));
      offset = events[events.length - 1].t + 1500;
    }
    return { files, events };
  });
  if (!result || !result.events.length) return;
  finishAuto({ version: 1, kind: 'auto', root: rootName, name: `Auto · ${rootName}`, files: result.files, events: result.events, duration: result.events[result.events.length - 1].t });
}

async function autoTypeSelection() {
  const ed = vscode.window.activeTextEditor;
  if (!ed || ed.selection.isEmpty) { vscode.window.showInformationMessage('Pawplay: select the code you want typed out (e.g. a whole method), then try again.'); return; }
  const doc = ed.document;
  const full = doc.getText();
  const lfOffset = (off) => off - (full.slice(0, off).match(/\r/g) || []).length;
  let start = lfOffset(doc.offsetAt(ed.selection.start));
  let end = lfOffset(doc.offsetAt(ed.selection.end));
  const lf = full.replace(/\r\n/g, '\n');
  // widen to whole lines so it types like a person would
  start = lf.lastIndexOf('\n', start - 1) + 1;
  if (end > 0 && lf[end - 1] !== '\n') { const nl = lf.indexOf('\n', end); end = nl < 0 ? lf.length : nl + 1; }
  let out;
  try { out = generateInsertion(lf, start, end, autoOpts()); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); return; }
  const name = path.basename(doc.uri.fsPath || doc.uri.path) || 'file.txt';
  const tape = { version: 1, kind: 'auto', name: `Auto · ${name} (selection)`, files: [{ id: 0, name, languageId: doc.languageId, eol: 'lf', initial: out.initial }], events: out.events.map((e) => Object.assign({ f: 0 }, e)) };
  // start with the cursor where the typing begins
  tape.events.unshift({ t: 0, f: 0, s: [start, start] });
  tape.events.forEach((e, i) => { if (i > 0) e.t += 600; });
  tape.duration = tape.events[tape.events.length - 1].t;
  finishAuto(tape);
}

function finishAuto(tape) {
  const id = library.save(tape);
  refresh();
  openItem(id, { autoplay: true });
}

async function autoPick() {
  const uris = await vscode.window.showOpenDialog({ canSelectMany: true, openLabel: 'Auto-type these files', defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri });
  if (uris) autoType(undefined, uris);
}

// ---------- library actions ----------

async function openItem(id, opts = {}) {
  if (cfg().get('playIn', 'player') === 'editor' && !opts.autoExport) {
    try { await playInEditor(library.load(id)); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); }
    return;
  }
  openPlayer(id, opts);
}

function openPlayer(id, opts = {}) {
  let tape;
  try { tape = library.load(id); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); return; }
  const existing = panels.get(id);
  if (existing) {
    existing.reveal();
    if (opts.autoExport) existing.webview.postMessage({ type: 'export' });
    return;
  }
  const panel = vscode.window.createWebviewPanel('pawplay.playerPanel', tape.name || 'Pawplay', vscode.ViewColumn.Active, {
    enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'media'), ctx.globalStorageUri]
  });
  panel.iconPath = vscode.Uri.joinPath(ctx.extensionUri, 'assets', 'icon.png');
  panels.set(id, panel);
  panel.onDidDispose(() => panels.delete(id));
  wirePlayer(panel, () => library.load(id), {
    name: () => (library.list(cfg().get('maxPauseMs')).find((i) => i.id === id) || {}).name || tape.name,
    saveTrim: (trim) => library.update(id, (t) => { if (trim) t.trim = trim; else delete t.trim; }),
    saveTerminal: (terminal) => library.update(id, (t) => { t.terminal = terminal; }),
    saveShowcase: (script) => library.update(id, (t) => { t.showcase = script; }),
    saveAudio: (audio) => library.update(id, (t) => { t.audio = audio; }),
    opts
  });
}

// audio files for sound tracks live in Pawplay's own storage, named by their content
// Settings writes go one at a time: VS Code loses writes when several land at once
// (typing a title sends one per keystroke). A newer value for the same key replaces a queued one.
let settingQueue = Promise.resolve();
const queuedSettings = new Map();
function saveSetting(key, value) {
  const fresh = !queuedSettings.has(key);
  queuedSettings.set(key, value);
  if (!fresh) return settingQueue;
  settingQueue = settingQueue.then(async () => {
    const v = queuedSettings.get(key);
    queuedSettings.delete(key);
    await cfg().update(key, v, vscode.ConfigurationTarget.Global);
  }).catch(() => { /* a bad value: VS Code shows its own error */ });
  return settingQueue;
}

function audioDir() {
  const dir = path.join(ctx.globalStorageUri.fsPath, 'audio');
  fs.mkdirSync(dir, { recursive: true });
  return vscode.Uri.file(dir);
}

async function pickAudio() {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: true, openLabel: 'Add to sound track', title: 'Pawplay: add audio',
    filters: { 'Audio': ['mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'm4a', 'aac', 'webm', 'weba'] }
  });
  if (!picked) return [];
  const dir = audioDir().fsPath;
  return picked.map((uri) => {
    const bytes = fs.readFileSync(uri.fsPath);
    const ext = path.extname(uri.fsPath).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp3';
    const file = crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 16) + ext;
    const out = path.join(dir, file);
    if (!fs.existsSync(out)) fs.writeFileSync(out, bytes);
    return { file, name: path.basename(uri.fsPath, path.extname(uri.fsPath)) };
  });
}

function wirePlayer(panel, loadTape, hooks) {
  const webview = panel.webview;
  webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'media'), ctx.globalStorageUri] };
  webview.html = playerHtml(webview, ctx.extensionUri);
  let first = true;
  webview.onDidReceiveMessage(async (m) => {
    const reply = (value) => webview.postMessage({ type: 'reply', id: m.id, value });
    try {
      switch (m.type) {
        case 'ready': {
          const tape = loadTape();
          webview.postMessage({ type: 'load', tape, name: hooks.name(), settings: settingsSnapshot(), folder: prettyPath(exportFolder()), soundBase: webview.asWebviewUri(audioDir()).toString(), autoExport: first && hooks.opts.autoExport, autoplay: first && hooks.opts.autoplay });
          first = false;
          break;
        }
        case 'setting': await saveSetting(m.key, m.value); break;
        case 'trim': if (hooks.saveTrim) hooks.saveTrim(m.trim); break;
        case 'terminal': if (hooks.saveTerminal) hooks.saveTerminal(m.terminal); break;
        case 'showcase': if (hooks.saveShowcase) hooks.saveShowcase(m.script); break;
        case 'audio': if (hooks.saveAudio) hooks.saveAudio(m.audio); break;
        case 'pickAudio': reply(await pickAudio()); break;
        case 'run': {
          const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Pawplay: running your code', cancellable: false }, (progress) =>
            runProject(m.files || [], m.inputs || [], (msg) => progress.report({ message: msg })));
          reply(result);
          break;
        }
        case 'pickPath': {
          const base = (hooks.name() || 'pawplay').replace(/[\\/:*?"<>|·]+/g, '').replace(/\s+/g, ' ').trim() || 'pawplay';
          const dir = exportFolder();
          if (cfg().get('export.askWhere', false)) {
            const filters = { webm: { 'WebM video': ['webm'] }, mp4: { 'MP4 video': ['mp4'] }, gif: { 'GIF': ['gif'] } }[m.ext];
            const uri = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(path.join(dir, `${base}.${m.ext}`)), filters, saveLabel: 'Export here' });
            reply(uri ? uri.fsPath : null);
          } else reply(uniquePath(dir, base, m.ext));
          break;
        }
        case 'pickFolder': await pickExportFolder(); break;
        case 'openSettings': openSettings(); break;
        case 'writeChunk': {
          const buf = Buffer.from(m.data, 'base64');
          if (m.index === 0) fs.writeFileSync(m.path, buf); else fs.appendFileSync(m.path, buf);
          reply(true);
          break;
        }
        case 'progress':
          busy = m.pct >= 0 && m.pct < 1 ? { label: m.label || 'Exporting', pct: m.pct } : null;
          sidebar.post();
          break;
        case 'exported': {
          busy = null; sidebar.post();
          const mb = (m.size / 1048576).toFixed(1);
          vscode.window.showInformationMessage(`Pawplay: exported ${path.basename(m.path)} (${mb} MB).`, 'Open', 'Show in folder').then((a) => {
            if (a === 'Open') vscode.env.openExternal(vscode.Uri.file(m.path));
            if (a === 'Show in folder') vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(m.path));
          });
          break;
        }
        case 'exportTape': await exportPawplay(loadTape(), hooks.name()); break;
      }
    } catch (e) {
      if (m.id) reply(null);
      vscode.window.showErrorMessage(`Pawplay: ${e.message}`);
    }
  });
}

async function exportPawplay(tape, name) {
  const base = (name || 'recording').replace(/[\\/:*?"<>|·]+/g, '').replace(/\s+/g, ' ').trim() || 'recording';
  const uri = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(path.join(exportFolder(), `${base}.pawplay`)), filters: { 'Pawplay recording': ['pawplay'] }, saveLabel: 'Save recording' });
  if (!uri) return;
  fs.writeFileSync(uri.fsPath, JSON.stringify(Object.assign({}, tape, { name })));
  vscode.window.showInformationMessage(`Pawplay: saved ${path.basename(uri.fsPath)}. Anyone with Pawplay can open it.`, 'Show in folder').then((a) => { if (a) vscode.commands.executeCommand('revealFileInOS', uri); });
}

async function importRecording() {
  const uris = await vscode.window.showOpenDialog({ canSelectMany: true, filters: { 'Pawplay recording': ['pawplay', 'json'] }, openLabel: 'Import' });
  if (!uris) return;
  let last;
  for (const u of uris) { try { last = library.importFile(u.fsPath); } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${path.basename(u.fsPath)}: ${e.message}`); } }
  refresh();
  if (last) openItem(last);
}

// ---------- sidebar ----------

class SidebarProvider {
  resolveWebviewView(view) {
    this.view = view;
    view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'media')] };
    view.webview.html = sidebarHtml(view.webview, ctx.extensionUri);
    view.webview.onDidReceiveMessage(async (m) => {
      try {
        switch (m.type) {
          case 'ready': this.post(); break;
          case 'setting': await saveSetting(m.key, m.value); break;
          case 'settings': for (const [k, v] of Object.entries(m.values)) saveSetting(k, v); await settingQueue; break;
          case 'openSettings': openSettings(m.section); break;
          case 'openExports': vscode.env.openExternal(vscode.Uri.file(exportFolder())); break;
          case 'recStart': startRecording(); break;
          case 'recPause': recorder.pause(); refresh(); break;
          case 'recResume': recorder.resume(); refresh(); break;
          case 'recStop': stopRecording(); break;
          case 'recDiscard': {
            const a = await vscode.window.showWarningMessage('Throw away this recording?', { modal: true }, 'Discard');
            if (a) stopRecording(true);
            break;
          }
          case 'recPick': pickRecordFiles(); break;
          case 'autoFile': autoType(); break;
          case 'autoSelection': autoTypeSelection(); break;
          case 'autoPick': autoPick(); break;
          case 'autoFolder': autoTypeFolder(); break;
          case 'open': openItem(m.id); break;
          case 'export': openPlayer(m.id, { autoExport: true }); break;
          case 'rename': {
            const cur = library.list(cfg().get('maxPauseMs')).find((i) => i.id === m.id);
            const name = await vscode.window.showInputBox({ prompt: 'Rename recording', value: cur ? cur.name : '' });
            if (name && name.trim()) { library.update(m.id, (t) => { t.name = name.trim(); }); const p = panels.get(m.id); if (p) p.title = name.trim(); refresh(); }
            break;
          }
          case 'delete': {
            const cur = library.list(cfg().get('maxPauseMs')).find((i) => i.id === m.id);
            const a = await vscode.window.showWarningMessage(`Delete "${cur ? cur.name : 'this recording'}"? This can't be undone.`, { modal: true }, 'Delete');
            if (a) { library.remove(m.id); const p = panels.get(m.id); if (p) p.dispose(); refresh(); }
            break;
          }
          case 'import': importRecording(); break;
          case 'openFolder': vscode.env.openExternal(vscode.Uri.file(library.dir)); break;
        }
      } catch (e) { vscode.window.showErrorMessage(`Pawplay: ${e.message}`); }
    });
  }

  post() {
    if (!this.view) return;
    const picked = (ctx.workspaceState.get('pawplay.picked', []) || []).map((u) => path.basename(vscode.Uri.parse(u).fsPath));
    this.view.webview.postMessage({
      type: 'state',
      state: {
        settings: settingsSnapshot(),
        library: library.list(cfg().get('maxPauseMs')),
        picked,
        busy,
        rec: { active: recorder.active, paused: !!recorder.paused, elapsed: recorder.elapsed(), files: recorder.active ? recorder.files.length : 0 }
      }
    });
  }
}

// ---------- .pawplay files ----------

class PawplayFileEditor {
  openCustomDocument(uri) { return { uri, dispose() {} }; }
  resolveCustomEditor(document, panel) {
    const load = () => validate(JSON.parse(fs.readFileSync(document.uri.fsPath, 'utf8')));
    let name = path.basename(document.uri.fsPath).replace(/\.pawplay$/i, '');
    try { name = load().name || name; } catch (_) { /* shown as error by the player */ }
    fileEditors.add(panel);
    panel.onDidDispose(() => fileEditors.delete(panel));
    wirePlayer(panel, load, { name: () => name, saveTrim: null, opts: {} });
  }
}

// ---------- old "type into a real editor" playback ----------

function step(speed, dir) {
  const i = SPEEDS.findIndex((s) => s >= speed);
  const idx = i < 0 ? SPEEDS.length - 1 : i;
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, idx + dir))];
}

async function askSpeed(current, live) {
  const def = current || cfg().get('defaultSpeed', 1);
  const items = SPEEDS.map((s) => ({ label: `${s}x`, value: s, description: s === def ? 'current' : undefined }));
  items.push({ label: 'Custom…', value: 0 });
  const pick = await vscode.window.showQuickPick(items, { title: live ? 'Change replay speed' : 'Replay speed' });
  if (!pick) return undefined;
  if (pick.value) return pick.value;
  const typed = await vscode.window.showInputBox({ prompt: 'Speed between 0.25 and 250', value: String(def), validateInput: (v) => (+v >= 0.25 && +v <= 250 ? null : 'Enter a number from 0.25 to 250') });
  return typed ? +typed : undefined;
}

async function playInEditor(tape) {
  if (editorPlayer.playing) { vscode.window.showWarningMessage('Pawplay: a replay is already running.'); return; }
  if (recorder.active) { vscode.window.showWarningMessage('Pawplay: stop recording before replaying.'); return; }
  const c = cfg();
  const speed = c.get('askSpeedBeforeReplay', true) ? await askSpeed() : c.get('defaultSpeed', 1);
  if (!speed) return;
  const result = await editorPlayer.play(tape, { speed, countdown: c.get('countdownSeconds', 3), maxIdle: c.get('maxPauseMs', 1500) });
  if (result.interrupted) vscode.window.showWarningMessage('Pawplay stopped because the replay file was edited by hand.');
}

// ---------- status bar ----------

function refresh() { updateUi(); if (sidebar) sidebar.post(); }

function updateUi() {
  vscode.commands.executeCommand('setContext', 'pawplay.playing', editorPlayer.playing);
  vscode.commands.executeCommand('setContext', 'pawplay.recording', recorder.active);
  if (recorder.active) {
    recItem.text = recorder.paused ? `$(debug-pause) Rec paused ${fmt(recorder.elapsed())}` : `$(record) Rec ${fmt(recorder.elapsed())}`;
    recItem.tooltip = 'Pawplay is recording. Click to stop and save.';
    recItem.command = 'pawplay.toggleRecording';
    recItem.backgroundColor = new vscode.ThemeColor(recorder.paused ? 'statusBarItem.warningBackground' : 'statusBarItem.errorBackground');
    recItem.show();
  } else {
    recItem.text = '$(play-circle) Pawplay';
    recItem.tooltip = 'Open Pawplay';
    recItem.command = 'pawplay.menu';
    recItem.backgroundColor = undefined;
    if (cfg().get('showStatusBar', true)) recItem.show(); else recItem.hide();
  }
  if (editorPlayer.playing) {
    playItem.text = editorPlayer.countdown ? `$(watch) Starting in ${editorPlayer.countdown}…` : `${editorPlayer.paused ? '$(debug-start) Paused' : '$(debug-pause)'} ${editorPlayer.progress()}`;
    speedItem.text = `$(dashboard) ${editorPlayer.speed}x`;
    playItem.show(); speedItem.show(); stopItem.show();
  } else { playItem.hide(); speedItem.hide(); stopItem.hide(); }
}

function deactivate() {
  if (recorder && recorder.active) {
    const tape = recorder.stop();
    if (tape && tape.events.some((e) => e.c)) { try { library.save(tape); } catch (_) { /* ignore */ } }
  }
  if (editorPlayer) editorPlayer.stop();
}

module.exports = { activate, deactivate };
