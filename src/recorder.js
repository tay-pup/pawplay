'use strict';
const vscode = require('vscode');
const path = require('path');

// Records every edit and cursor move across files into a "tape":
// { version, kind: 'recording', created, files: [{ id, name, languageId, eol, initial }], events: [{ t, f, c?, s? }] }

const TRACKED_SCHEMES = new Set(['file', 'untitled']);

class Recorder {
  constructor() {
    this.active = false;
    this.disposables = [];
    this.shadow = new Map(); // uri -> text before the next change
  }

  start(opts = {}) {
    if (this.active) return;
    this.active = true;
    this.paused = false;
    this.pausedTotal = 0;
    this.t0 = Date.now();
    this.files = [];
    this.fileIds = new Map();
    this.uriById = [];
    this.tapeText = [];
    this.events = [];
    this.shadow.clear();
    this.scope = opts.scope || 'all';
    this.picked = new Set(opts.picked || []);
    this.cursor = opts.cursor !== false;
    for (const doc of vscode.workspace.textDocuments) this.snapshot(doc);

    this.disposables.push(
      vscode.workspace.onDidOpenTextDocument((doc) => this.snapshot(doc)),
      vscode.workspace.onDidChangeTextDocument((e) => this.onChange(e)),
      vscode.window.onDidChangeTextEditorSelection((e) => this.onSelection(e.textEditor)),
      vscode.window.onDidChangeActiveTextEditor((ed) => { if (ed) this.onSelection(ed); })
    );
    if (vscode.window.activeTextEditor) this.onSelection(vscode.window.activeTextEditor);
  }

  pause() {
    if (!this.active || this.paused) return;
    this.paused = true;
    this.pauseStart = Date.now();
  }

  resume() {
    if (!this.active || !this.paused) return;
    this.pausedTotal += Date.now() - this.pauseStart;
    this.paused = false;
    // anything edited while paused appears as an instant cut, so the tape stays consistent
    const t = this.now();
    this.uriById.forEach((key, id) => {
      const cur = this.shadow.get(key);
      if (cur !== undefined && cur !== this.tapeText[id]) {
        this.events.push({ t, f: id, c: [[0, this.tapeText[id].length, cur]], cut: true });
        this.tapeText[id] = cur;
      }
    });
    if (vscode.window.activeTextEditor) this.onSelection(vscode.window.activeTextEditor);
  }

  now() { return Date.now() - this.t0 - this.pausedTotal - (this.paused ? Date.now() - this.pauseStart : 0); }

  stop() {
    if (!this.active) return null;
    if (this.paused) this.resume();
    this.active = false;
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.shadow.clear();
    const duration = this.events.length ? this.events[this.events.length - 1].t : 0;
    this.lastFileCount = this.files.length;
    return {
      version: 1,
      kind: 'recording',
      created: new Date(this.t0).toISOString(),
      duration,
      files: this.files,
      events: this.events
    };
  }

  elapsed() { return this.active ? this.now() : 0; }

  tracked(doc) { return TRACKED_SCHEMES.has(doc.uri.scheme) && !this.isIgnored(doc); }

  inScope(doc) { return this.scope === 'all' || this.picked.has(doc.uri.toString()); }

  isIgnored(doc) { return typeof this.ignore === 'function' && this.ignore(doc); }

  snapshot(doc) {
    if (!this.tracked(doc)) return;
    const key = doc.uri.toString();
    if (!this.shadow.has(key)) this.shadow.set(key, doc.getText());
  }

  fileId(doc, initialText) {
    const key = doc.uri.toString();
    if (this.fileIds.has(key)) return this.fileIds.get(key);
    const id = this.files.length;
    const name = doc.isUntitled ? `${doc.uri.path || 'Untitled'}.txt` : path.basename(doc.uri.fsPath);
    this.files.push({
      id,
      name,
      languageId: doc.languageId,
      eol: doc.eol === vscode.EndOfLine.CRLF ? 'crlf' : 'lf',
      initial: initialText !== undefined ? initialText : (this.shadow.get(key) ?? doc.getText())
    });
    this.fileIds.set(key, id);
    this.uriById[id] = key;
    this.tapeText[id] = this.files[id].initial;
    return id;
  }

  onChange(e) {
    const doc = e.document;
    if (!this.tracked(doc) || !e.contentChanges.length) return;
    const key = doc.uri.toString();
    const before = this.shadow.has(key) ? this.shadow.get(key) : undefined;
    if (before === undefined) { this.shadow.set(key, doc.getText()); return; } // can't know the old text
    const c = e.contentChanges.map((ch) => [ch.rangeOffset, ch.rangeLength, ch.text]);
    // update shadow (changes refer to the old text; apply from the end)
    const apply = (text) => { for (const [o, d, x] of c.slice().sort((a, b) => b[0] - a[0])) text = text.slice(0, o) + x + text.slice(o + d); return text; };
    const after = apply(before);
    this.shadow.set(key, after);
    if (this.paused || !this.inScope(doc)) return;
    const f = this.fileId(doc, before);
    if (this.tapeText[f] !== before) {
      // file changed while paused and wasn't caught yet: cut to the right text first
      this.events.push({ t: this.now(), f, c: [[0, this.tapeText[f].length, before]], cut: true });
    }
    this.tapeText[f] = after;
    const ed = vscode.window.activeTextEditor;
    const ev = { t: this.now(), f, c };
    if (ed && ed.document === doc) ev.s = [doc.offsetAt(ed.selection.anchor), doc.offsetAt(ed.selection.active)];
    this.events.push(ev);
  }

  onSelection(editor) {
    const doc = editor.document;
    if (!this.tracked(doc) || this.paused || !this.inScope(doc)) return;
    const key = doc.uri.toString();
    if (!this.shadow.has(key)) this.shadow.set(key, doc.getText());
    const f = this.fileId(doc, this.shadow.get(key));
    const s = [doc.offsetAt(editor.selection.anchor), doc.offsetAt(editor.selection.active)];
    const last = this.events[this.events.length - 1];
    const t = this.now();
    // fold the selection into the edit that just caused it
    if (last && last.f === f && last.c && t - last.t < 30) { last.s = s; return; }
    if (!this.cursor && last && last.f === f) return; // cursor moves off: only keep file switches
    if (last && last.f === f && !last.c && last.s && last.s[0] === s[0] && last.s[1] === s[1]) return;
    this.events.push({ t, f, s });
  }
}

module.exports = { Recorder };
