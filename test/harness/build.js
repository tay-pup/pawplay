// Builds the real webview HTML with a fake VS Code API around it, for browser testing.
const Module = require('module');
const fake = require('../fake-vscode');
fake.Uri.joinPath = (base, ...p) => ({ toString: () => '/' + p.join('/'), path: '/' + p.join('/') });
Module._load = ((o) => function (r, ...a) { return r === 'vscode' ? fake : o.call(this, r, ...a); })(Module._load);
const fs = require('fs');
const path = require('path');
const { playerHtml, sidebarHtml, settingsHtml } = require('../../src/webviews');
const { generate } = require('../../src/generator');
const webview = { cspSource: "'self'", asWebviewUri: (u) => u.toString() };
const ext = { path: '' };
const vars = `<style>:root{--vscode-font-family:"Segoe UI",sans-serif;--vscode-font-size:13px;--vscode-foreground:#e1dff0;--vscode-editor-background:#2d2b55;--vscode-editor-foreground:#ffffff;--vscode-button-background:#fad000;--vscode-button-foreground:#2d2b55;--vscode-button-hoverBackground:#ffe04d;--vscode-button-secondaryBackground:#3b3870;--vscode-button-secondaryForeground:#ffffff;--vscode-button-secondaryHoverBackground:#4a4790;--vscode-dropdown-background:#1e1e3f;--vscode-dropdown-foreground:#fff;--vscode-dropdown-border:#4d4a8c;--vscode-sideBar-background:#222244;--vscode-sideBarSectionHeader-background:#2d2b55;--vscode-list-hoverBackground:#2d2b55;--vscode-progressBar-background:#fad000;--vscode-editorWidget-background:#222244;--vscode-panel-border:#1e1e3f;--vscode-editorLineNumber-foreground:#a599e9;--vscode-editorCursor-foreground:#fad000;--vscode-editor-selectionBackground:#b362ff55;--vscode-focusBorder:#fad000}body{background:var(--vscode-sideBar-background)}</style>`;
const mock = (initMsg) => `<script>
window.__msgs=[];window.__file=[];
window.acquireVsCodeApi=()=>({postMessage(m){window.__msgs.push(m);
  if(m.type==='ready'&&${JSON.stringify(!!initMsg)})setTimeout(()=>window.postMessage(window.__init,'*'),10);
  if(m.type==='pickPath')setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:'/tmp/out.'+m.ext},'*'),10);
  if(m.type==='run')setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:{script:['$ dotnet run','Guess my number (1-100)!','> {50}','Nope, go higher.','> {68}','Got it in 2 tries!',''].join(String.fromCharCode(10))}},'*'),300);
  if(m.type==='writeChunk'){window.__file[m.index]=m.data;setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:true},'*'),1);}
},setState(){},getState(){}});
window.__init=${JSON.stringify(initMsg || null)};
</script>`;
const inject = (html, initMsg) => html.replace('<head>', '<head><meta charset="utf-8">' + vars + mock(initMsg)).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');

const cs = fs.readFileSync(path.join(__dirname, '../fixtures/Program.cs'), 'utf8');
const py = fs.readFileSync(path.join(__dirname, '../fixtures/app.py'), 'utf8');
const e1 = generate(cs, { seed: 4 }).map((e) => ({ ...e, f: 0 }));
const off = e1[e1.length - 1].t + 1500;
const e2 = generate(py, { seed: 9 }).map((e) => ({ ...e, f: 1, t: e.t + off }));
const tape = { version: 1, kind: 'auto', files: [{ id: 0, name: 'Program.cs', languageId: 'csharp', initial: '' }, { id: 1, name: 'app.py', languageId: 'python', initial: '' }], events: e1.concat(e2) };
const settings = { maxPauseMs: 1500, countdownSeconds: 3, playIn: 'player', 'record.scope': 'all', 'record.cursor': true, 'record.openPlayerAfter': true, 'auto.wordsPerMinute': 75, 'auto.typos': 0.04, 'auto.fixMistakes': 0.12, 'auto.autocomplete': 0.7, 'auto.hopAround': 0.35, 'auto.randomSeed': true, 'view.theme': 'match', 'view.aspect': 'wide', 'view.title': '', 'view.frame': 'window', 'view.fontSize': 30, 'view.lineNumbers': true, 'view.formatMarkdown': true, 'export.format': 'video', 'export.videoType': 'mp4', 'export.resolution': '1080', 'export.fps': 60, 'export.speed': 10, 'export.askWhere': false };
fs.writeFileSync(path.join(__dirname, '../../player-test.html'), inject(playerHtml(webview, ext), { type: 'load', tape, name: 'Program.cs + app.py', settings, folder: '~/Videos/Pawplay' }));
fs.writeFileSync(path.join(__dirname, '../../settings-test.html'), inject(settingsHtml(webview, ext), { type: 'state', settings, folder: '~/Videos/Pawplay' }));
fs.writeFileSync(path.join(__dirname, '../../settings.json'), JSON.stringify(settings));
const extra = { 'live.mode': 'auto', 'live.shell': 'powershell', 'live.size': 45, 'live.fontSize': 24 };
Object.assign(settings, extra);
for (const [file, out] of [['/home/claude/videos/live-game.json', 'player-game-test.html'], ['/home/claude/videos/live-web.json', 'player-web-test.html']]) {
  const t = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (out.includes('game')) delete t.terminal;
  fs.writeFileSync(path.join(__dirname, '../../' + out), inject(playerHtml(webview, ext), { type: 'load', tape: t, name: out.includes('game') ? 'Guessing game' : 'Portfolio hero', settings, folder: '~/Videos/Pawplay' }));
}
{
  // keeps the real Content-Security-Policy, so inline-script and iframe rules are tested for real
  const t = JSON.parse(fs.readFileSync('/home/claude/videos/live-js.json', 'utf8'));
  const strictView = { cspSource: 'http://127.0.0.1:8765', asWebviewUri: (u) => u.toString() };
  const html = playerHtml(strictView, ext).replace('<head>', '<head><meta charset="utf-8">' + vars + mock({ type: 'load', tape: t, name: 'Pawplay Stats page', settings: Object.assign({}, settings, { 'live.runJs': true }), folder: '~/Videos/Pawplay' }));
  fs.writeFileSync(path.join(__dirname, '../../player-js-test.html'), html);
}
const side = inject(sidebarHtml(webview, ext), null);
fs.writeFileSync(path.join(__dirname, '../../sidebar-test.html'), side);
console.log('events', tape.events.length);
