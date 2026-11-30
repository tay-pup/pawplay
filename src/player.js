'use strict';
const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fmt(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

// Plays a tape back into fresh copies of its files, in a temp folder,
// so the real files are never touched.
class Player {
  constructor(onStateChange) {
    this.onStateChange = onStateChange || (() => {});
    this.playing = false;
    this.paused = false;
    this.speed = 1;
    this.docs = [];
    this.ownedUris = new Set();
    this.applying = 0;
  }

  owns(doc) { return this.ownedUris.has(doc.uri.toString()); }

  setSpeed(x) { this.speed = Math.min(250, Math.max(0.25, x)); this.onStateChange(); }
  togglePause() { if (this.playing) { this.paused = !this.paused; this.onStateChange(); } }
  stop() { this.stopped = true; }

  progress() {
    if (!this.playing) return '';
    return `${fmt(this.vt || 0)} / ${fmt(this.total || 0)}`;
  }

  async play(tape, opts) {
    if (this.playing) throw new Error('A replay is already running.');
    this.playing = true;
    this.paused = false;
    this.stopped = false;
    this.speed = opts.speed;
    this.tape = tape;
    this.vt = 0;
    this.docs = [];
    this.ownedUris = new Set();
    this.onStateChange();
    const watch = vscode.workspace.onDidChangeTextDocument((e) => {
      if (this.playing && !this.applying && e.contentChanges.length && this.owns(e.document)) {
        this.interrupted = true;
        this.stopped = true;
      }
    });
    try {
      await this.prepare(tape);
      const times = this.timeline(tape.events, opts.maxIdle);
      this.total = times.length ? times[times.length - 1] : 0;

      for (let c = opts.countdown || 0; c > 0 && !this.stopped; c--) {
        this.countdown = c;
        this.onStateChange();
        await sleep(1000);
      }
      this.countdown = 0;
      this.onStateChange();

      let i = 0;
      let last = Date.now();
      let lastUi = 0;
      while (i < tape.events.length && !this.stopped) {
        const now = Date.now();
        if (!this.paused) this.vt += (now - last) * this.speed;
        last = now;
        if (this.paused) { await sleep(60); continue; }

        // everything that is due now, merged where possible
        const due = [];
        while (i < tape.events.length && times[i] <= this.vt && due.length < 400) due.push(tape.events[i++]);
        for (const ev of merge(due)) {
          if (this.stopped) break;
          await this.apply(ev);
        }
        if (now - lastUi > 250) { lastUi = now; this.onStateChange(); }
        if (i < tape.events.length) {
          const wait = (times[i] - this.vt) / this.speed;
          await sleep(Math.max(0, Math.min(40, wait)));
        }
      }
      // tidy up: save the temp copies so closing them never asks to save
      for (const d of this.docs) { try { if (d && d.isDirty) await d.save(); } catch (_) { /* ignore */ } }
      return { finished: !this.stopped, interrupted: !!this.interrupted };
    } finally {
      watch.dispose();
      this.playing = false;
      this.paused = false;
      this.interrupted = false;
      this.onStateChange();
    }
  }

  timeline(events, maxIdle) {
    const cap = maxIdle > 0 ? maxIdle : Infinity;
    const out = new Array(events.length);
    let prev = 0, acc = 0;
    for (let k = 0; k < events.length; k++) {
      const gap = Math.max(0, events[k].t - prev);
      acc += k === 0 ? Math.min(gap, 400) : Math.min(gap, cap);
      prev = events[k].t;
      out[k] = acc;
    }
    return out;
  }

  async prepare(tape) {
    const root = path.join(os.tmpdir(), 'pawplay', String(Date.now()));
    for (const f of tape.files) {
      const dir = path.join(root, String(f.id));
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, f.name.replace(/[\\/:*?"<>|]/g, '_') || `file${f.id}.txt`);
      fs.writeFileSync(file, f.initial || '', 'utf8');
      const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
      this.docs[f.id] = doc;
      this.ownedUris.add(doc.uri.toString());
      if (f.languageId && doc.languageId !== f.languageId) {
        try { await vscode.languages.setTextDocumentLanguage(doc, f.languageId); } catch (_) { /* unknown language */ }
      }
    }
    // start on the first file that the tape touches
    const first = tape.events.length ? tape.events[0].f || 0 : 0;
    await this.focus(first, tape);
  }

  async focus(f, tape) {
    const doc = this.docs[f];
    const ed = vscode.window.activeTextEditor;
    if (ed && ed.document === doc) return ed;
    const editor = await vscode.window.showTextDocument(doc, { preview: false, preserveFocus: false });
    const want = tape && tape.files[f] && tape.files[f].eol === 'crlf' ? vscode.EndOfLine.CRLF : vscode.EndOfLine.LF;
    if (editor.document.eol !== want) {
      this.applying++;
      try { await editor.edit((b) => b.setEndOfLine(want), { undoStopBefore: false, undoStopAfter: false }); } finally { this.applying--; }
    }
    return editor;
  }

  async apply(ev) {
    const f = ev.f || 0;
    let editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== this.docs[f]) editor = await this.focus(f, this.tape);
    const doc = editor.document;
    if (ev.c && ev.c.length) {
      const ranges = ev.c.map(([o, d, x]) => [new vscode.Range(doc.positionAt(o), doc.positionAt(o + d)), x]);
      this.applying++;
      try {
        await editor.edit((b) => { for (const [r, x] of ranges) b.replace(r, x); }, { undoStopBefore: false, undoStopAfter: false });
      } finally { this.applying--; }
    }
    if (ev.s) {
      const a = doc.positionAt(ev.s[0]);
      const b = doc.positionAt(ev.s[1]);
      editor.selection = new vscode.Selection(a, b);
      editor.revealRange(new vscode.Range(b, b), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
  }
}

// Merge runs of plain single-character typing into one edit so high speeds stay smooth.
function merge(events) {
  const out = [];
  for (const ev of events) {
    const prev = out[out.length - 1];
    if (prev && prev.c && ev.c && prev.c.length === 1 && ev.c.length === 1 && (prev.f || 0) === (ev.f || 0)) {
      const [po, pd, px] = prev.c[0];
      const [o, d, x] = ev.c[0];
      if (pd === 0 && d === 0 && o === po + px.length && (!prev.s || prev.s[1] === po + px.length)) {
        out[out.length - 1] = { t: ev.t, f: ev.f, c: [[po, 0, px + x]], s: ev.s };
        continue;
      }
    }
    out.push(ev);
  }
  return out;
}

module.exports = { Player, fmt, _merge: merge };
