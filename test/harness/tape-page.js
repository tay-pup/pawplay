// node test/harness/tape-page.js <tape.json> <out.html> '<settings json>'  — a player page with the real CSP
const Module = require('module');
const fake = require('../fake-vscode');
fake.Uri.joinPath = (base, ...p) => ({ toString: () => '/' + p.join('/'), path: '/' + p.join('/') });
Module._load = ((o) => function (r, ...a) { return r === 'vscode' ? fake : o.call(this, r, ...a); })(Module._load);
const fs = require('fs');
const path = require('path');
const { playerHtml } = require('../../src/webviews');
const [tapeFile, out, extra = '{}'] = process.argv.slice(2);
const base = JSON.parse(fs.readFileSync(path.join(__dirname, '../../settings.json'), 'utf8'));
const settings = Object.assign(base, { 'live.mode': 'auto', 'live.size': 45, 'live.runJs': true }, JSON.parse(extra));
const tape = JSON.parse(fs.readFileSync(tapeFile, 'utf8'));
const vars = fs.readFileSync(path.join(__dirname, '../../player-js-test.html'), 'utf8').match(/<style>:root\{[\s\S]*?<\/style>/)[0];
const mock = `<script>window.__msgs=[];window.__file=[];window.__init=${JSON.stringify({ type: 'load', tape, name: tape.root || tape.name, settings, folder: '~/Videos/Pawplay', soundBase: 'http://127.0.0.1:8765/test-audio' })};window.__pick=[];window.__saved=null;
window.acquireVsCodeApi=()=>({postMessage(m){window.__msgs.push(m);
  if(m.type==='ready')setTimeout(()=>window.postMessage(window.__init,'*'),10);
  if(m.type==='pickAudio')setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:window.__pick},'*'),10);
  if(m.type==='audio')window.__saved=m.audio;
  if(m.type==='pickPath')setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:'/tmp/out.'+m.ext},'*'),10);
  if(m.type==='writeChunk'){window.__file[m.index]=m.data;setTimeout(()=>window.postMessage({type:'reply',id:m.id,value:true},'*'),1);}
},setState(){},getState(){}});</script>`;
const html = playerHtml({ cspSource: 'http://127.0.0.1:8765', asWebviewUri: (u) => u.toString() }, { path: '' }).replace('<head>', '<head><meta charset="utf-8">' + vars + mock);
fs.writeFileSync(out, html);
