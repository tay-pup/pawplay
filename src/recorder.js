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

  start() {
    if (this.active) return;
    this.active = true;
    this.t0 = Date.now();
    this.files = [];
    this.fileIds = new Map();
    this.events = [];
    this.shadow.clear();
    for (const doc of vscode.workspace.textDocuments) this.snapshot(doc);

    this.disposables.push(
      vscode.workspace.onDidOpenTextDocument((doc) => this.snapshot(doc)),
      vscode.workspace.onDidChangeTextDocument((e) => this.onChange(e)),
      vscode.window.onDidChangeTextEditorSelection((e) => this.onSelection(e.textEditor)),
      vscode.window.onDidChangeActiveTextEditor((ed) => { if (ed) this.onSelection(ed); })
    );
    if (vscode.window.activeTextEditor) this.onSelection(vscode.window.activeTextEditor);
  }

  stop() {
    if (!this.active) return null;
    this.active = false;
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.shadow.clear();
    const duration = this.events.length ? this.events[this.events.length - 1].t : 0;
    return {
      version: 1,
      kind: 'recording',
      created: new Date(this.t0).toISOString(),
      duration,
      files: this.files,
      events: this.events
    };
  }

  elapsed() { return this.active ? Date.now() - this.t0 : 0; }

  tracked(doc) { return TRACKED_SCHEMES.has(doc.uri.scheme) && !this.isIgnored(doc); }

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
    return id;
  }

  onChange(e) {
    const doc = e.document;
    if (!this.tracked(doc) || !e.contentChanges.length) return;
    const key = doc.uri.toString();
    const before = this.shadow.has(key) ? this.shadow.get(key) : undefined;
    if (before === undefined) { this.shadow.set(key, doc.getText()); return; } // can't know the old text
    const f = this.fileId(doc, before);
    const c = e.contentChanges.map((ch) => [ch.rangeOffset, ch.rangeLength, ch.text]);
    // update shadow (changes refer to the old text; apply from the end)
    let text = before;
    for (const [o, d, x] of c.slice().sort((a, b) => b[0] - a[0])) text = text.slice(0, o) + x + text.slice(o + d);
    this.shadow.set(key, text);
    const ed = vscode.window.activeTextEditor;
    const ev = { t: Date.now() - this.t0, f, c };
    if (ed && ed.document === doc) ev.s = [doc.offsetAt(ed.selection.anchor), doc.offsetAt(ed.selection.active)];
    this.events.push(ev);
  }

  onSelection(editor) {
    const doc = editor.document;
    if (!this.tracked(doc)) return;
    const key = doc.uri.toString();
    if (!this.shadow.has(key)) this.shadow.set(key, doc.getText());
    const f = this.fileId(doc, this.shadow.get(key));
    const s = [doc.offsetAt(editor.selection.anchor), doc.offsetAt(editor.selection.active)];
    const last = this.events[this.events.length - 1];
    const t = Date.now() - this.t0;
    // fold the selection into the edit that just caused it
    if (last && last.f === f && last.c && t - last.t < 30) { last.s = s; return; }
    if (last && last.f === f && !last.c && last.s && last.s[0] === s[0] && last.s[1] === s[1]) return;
    this.events.push({ t, f, s });
  }
}

module.exports = { Recorder };
