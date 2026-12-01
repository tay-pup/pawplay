const Module = require('module');
const fake = require('./fake-vscode');
const origLoad = Module._load;
Module._load = function (req, ...rest) { return req === 'vscode' ? fake : origLoad.call(this, req, ...rest); };
const fs = require('fs');
const path = require('path');
const { Recorder } = require('../src/recorder');
const { Player } = require('../src/player');
const { generate } = require('../src/generator');
const { window, workspace, Position, Selection } = fake;

function rnd(seed) { let a = seed; return () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296); }

async function userTypes(doc, steps, r) {
  const ed = await window.showTextDocument(doc);
  for (let i = 0; i < steps; i++) {
    const len = doc.getText().length;
    const o = Math.floor(r() * (len + 1));
    const pos = doc.positionAt(o);
    const roll = r();
    if (roll < 0.6) {
      const txt = ['a', 'b', ' ', '\n', '{', '}', 'hello', '\n    ', ';'][Math.floor(r() * 9)];
      await ed.edit((b) => b.replace(new fake.Range(pos, pos), txt));
    } else if (roll < 0.85 && len > 0) {
      const end = doc.positionAt(Math.min(len, doc.offsetAt(pos) + 1 + Math.floor(r() * 4)));
      await ed.edit((b) => b.replace(new fake.Range(pos, end), ''));
    } else {
      const p2 = doc.positionAt(Math.floor(r() * (len + 1)));
      ed.selection = new Selection(p2, p2);
    }
    await new Promise((res) => setTimeout(res, 1));
  }
}

(async () => {
  let fails = 0;
  // 1) recording across two files (one CRLF) then replay at 250x
  for (let seed = 1; seed <= 15; seed++) {
    const r = rnd(seed);
    const a = workspace._addDoc(`A${seed}.cs`, 'class A\r\n{\r\n    int x;\r\n}\r\n', 'csharp');
    const b = workspace._addDoc(`b${seed}.py`, 'def f():\n    return 1\n', 'python');
    const rec = new Recorder();
    rec.start();
    await userTypes(a, 40, r);
    await userTypes(b, 30, r);
    await userTypes(a, 30, r);
    const tape = JSON.parse(JSON.stringify(rec.stop()));
    const player = new Player(() => {});
    const res = await player.play(tape, { speed: 250, countdown: 0, maxIdle: 50 });
    const outA = player.docs[tape.files.findIndex((f) => f.name === `A${seed}.cs`)];
    const outB = player.docs[tape.files.findIndex((f) => f.name === `b${seed}.py`)];
    const ok = res.finished && outA.getText() === a.getText() && outB.getText() === b.getText();
    if (!ok) { fails++; console.log('RECORD/REPLAY MISMATCH seed', seed, JSON.stringify(outA.getText()), JSON.stringify(a.getText())); }
  }
  // 1b) pause / resume: edits made while paused become a clean cut, replay still ends exactly right
  for (let seed = 21; seed <= 30; seed++) {
    const r = rnd(seed);
    const a = workspace._addDoc(`P${seed}.cs`, 'class P\n{\n}\n', 'csharp');
    const b = workspace._addDoc(`q${seed}.txt`, 'notes\n', 'plaintext');
    const rec = new Recorder();
    rec.start({ scope: seed % 2 ? 'all' : 'picked', picked: [a.uri.toString(), b.uri.toString()] });
    await userTypes(a, 20, r);
    rec.pause();
    await userTypes(a, 15, r);
    await userTypes(b, 10, r);
    rec.resume();
    await userTypes(b, 10, r);
    await userTypes(a, 10, r);
    rec.pause();
    await userTypes(a, 5, r);
    const tape = JSON.parse(JSON.stringify(rec.stop()));
    const player = new Player(() => {});
    await player.play(tape, { speed: 250, countdown: 0, maxIdle: 50 });
    const outA = player.docs[tape.files.findIndex((f) => f.name === `P${seed}.cs`)];
    const outB = player.docs[tape.files.findIndex((f) => f.name === `q${seed}.txt`)];
    if (outA.getText() !== a.getText() || outB.getText() !== b.getText()) { fails++; console.log('PAUSE MISMATCH seed', seed); }
  }
  // 1c) scope: files outside the picked set are never recorded
  {
    const a = workspace._addDoc('in.txt', 'x\n'); const b = workspace._addDoc('out.txt', 'y\n');
    const rec = new Recorder();
    rec.start({ scope: 'picked', picked: [a.uri.toString()] });
    await userTypes(a, 5, rnd(3)); await userTypes(b, 5, rnd(4));
    const tape = rec.stop();
    if (tape.files.some((f) => f.name === 'out.txt')) { fails++; console.log('scope leak'); }
  }
  // 2) auto replay of fixtures through the player (CRLF fixture included)
  for (const f of fs.readdirSync(path.join(__dirname, 'fixtures'))) {
    const want = fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8').replace(/\r\n/g, '\n');
    if (!want) continue;
    const events = generate(want, { seed: 5 }).map((e) => ({ ...e, f: 0 }));
    const player = new Player(() => {});
    const res = await player.play({ files: [{ id: 0, name: f, languageId: 'plaintext', eol: 'lf', initial: '' }], events }, { speed: 250, countdown: 0, maxIdle: 0 });
    if (!res.finished || player.docs[0].getText() !== want) { fails++; console.log('AUTO MISMATCH', f); }
  }
  // 3) hand edit during replay stops it cleanly
  {
    const want = fs.readFileSync(path.join(__dirname, 'fixtures', 'Program.cs'), 'utf8');
    const events = generate(want, { seed: 9 }).map((e) => ({ ...e, f: 0 }));
    const player = new Player(() => {});
    const p = player.play({ files: [{ id: 0, name: 'X.cs', eol: 'lf', initial: '' }], events }, { speed: 1, countdown: 0, maxIdle: 0 });
    await new Promise((r) => setTimeout(r, 400));
    const ed = window.activeTextEditor;
    await ed.edit((b) => b.replace(new fake.Range(new Position(0, 0), new Position(0, 0)), 'oops'));
    const res = await p;
    if (!res.interrupted) { fails++; console.log('did not detect manual edit'); }
  }
  console.log(fails ? `FAILED ${fails}` : 'e2e ok: record/replay, pause/resume cuts, scope, auto-replay, manual edit detection');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
