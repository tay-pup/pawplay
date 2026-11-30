'use strict';
// Minimal stand-in for the VS Code API, faithful where Pawplay depends on it:
// offsets <-> positions, EOL normalisation of inserted text, change events with
// rangeOffset/rangeLength, selection events, active editor switching.
const fs = require('fs');

class Emitter {
  constructor() { this.l = []; }
  event = (fn) => { this.l.push(fn); return { dispose: () => { this.l = this.l.filter((x) => x !== fn); } }; };
  fire(e) { for (const fn of this.l.slice()) fn(e); }
}

class Position { constructor(line, character) { this.line = line; this.character = character; } }
class Range { constructor(a, b) { this.start = a; this.end = b; } }
class Selection extends Range { constructor(anchor, active) { super(anchor, active); this.anchor = anchor; this.active = active; } }

const EndOfLine = { LF: 1, CRLF: 2 };

class Uri {
  constructor(scheme, p) { this.scheme = scheme; this.path = p; this.fsPath = p; }
  static file(p) { return new Uri('file', p); }
  toString() { return `${this.scheme}://${this.path}`; }
}

const onChange = new Emitter(), onOpen = new Emitter(), onSel = new Emitter(), onActive = new Emitter();

class TextDocument {
  constructor(uri, text, languageId) {
    this.uri = uri; this.text = text; this.languageId = languageId || 'plaintext';
    this.eol = text.includes('\r\n') ? EndOfLine.CRLF : EndOfLine.LF;
    this.isUntitled = uri.scheme === 'untitled'; this.isDirty = false;
  }
  getText() { return this.text; }
  get lineStarts() {
    const s = [0];
    for (let i = 0; i < this.text.length; i++) if (this.text[i] === '\n') s.push(i + 1);
    return s;
  }
  positionAt(off) {
    off = Math.max(0, Math.min(this.text.length, off));
    const ls = this.lineStarts;
    let line = 0;
    while (line + 1 < ls.length && ls[line + 1] <= off) line++;
    // an offset between \r and \n snaps back to before \r, like VS Code
    let ch = off - ls[line];
    const lineText = this.text.slice(ls[line], (ls[line + 1] ?? this.text.length + 1) - 1);
    const contentLen = lineText.endsWith('\r') ? lineText.length - 1 : lineText.length;
    if (ch > contentLen) ch = contentLen;
    return new Position(line, ch);
  }
  offsetAt(pos) {
    const ls = this.lineStarts;
    const line = Math.max(0, Math.min(ls.length - 1, pos.line));
    return Math.min(this.text.length, ls[line] + pos.character);
  }
  async save() { this.isDirty = false; return true; }
}

class TextEditor {
  constructor(doc) { this.document = doc; this._sel = new Selection(new Position(0, 0), new Position(0, 0)); }
  get selection() { return this._sel; }
  set selection(s) { this._sel = s; onSel.fire({ textEditor: this, selections: [s] }); }
  revealRange() {}
  async edit(cb) {
    const doc = this.document;
    const ops = [];
    let eolChange = null;
    cb({
      replace: (r, x) => ops.push([doc.offsetAt(r.start), doc.offsetAt(r.end), x]),
      insert: (p, x) => ops.push([doc.offsetAt(p), doc.offsetAt(p), x]),
      delete: (r) => ops.push([doc.offsetAt(r.start), doc.offsetAt(r.end), '']),
      setEndOfLine: (e) => { eolChange = e; }
    });
    if (eolChange) {
      const before = doc.text;
      doc.eol = eolChange;
      doc.text = eolChange === EndOfLine.CRLF ? before.replace(/\r?\n/g, '\r\n') : before.replace(/\r\n/g, '\n');
      if (doc.text !== before) onChange.fire({ document: doc, contentChanges: [{ rangeOffset: 0, rangeLength: before.length, text: doc.text }] });
    }
    if (!ops.length) return true;
    const nl = doc.eol === EndOfLine.CRLF ? '\r\n' : '\n';
    const changes = ops.map(([a, b, x]) => ({ rangeOffset: a, rangeLength: b - a, text: x.replace(/\r?\n/g, nl) }));
    let text = doc.text;
    for (const c of changes.slice().sort((p, q) => q.rangeOffset - p.rangeOffset)) text = text.slice(0, c.rangeOffset) + c.text + text.slice(c.rangeOffset + c.rangeLength);
    doc.text = text; doc.isDirty = true;
    onChange.fire({ document: doc, contentChanges: changes });
    return true;
  }
}

const docs = [];
const editors = new Map();
const window = {
  activeTextEditor: undefined,
  onDidChangeTextEditorSelection: onSel.event,
  onDidChangeActiveTextEditor: onActive.event,
  async showTextDocument(doc) {
    let ed = editors.get(doc);
    if (!ed) { ed = new TextEditor(doc); editors.set(doc, ed); }
    if (window.activeTextEditor !== ed) { window.activeTextEditor = ed; onActive.fire(ed); }
    return ed;
  }
};
const workspace = {
  get textDocuments() { return docs; },
  onDidChangeTextDocument: onChange.event,
  onDidOpenTextDocument: onOpen.event,
  async openTextDocument(arg) {
    const uri = arg instanceof Uri ? arg : Uri.file(arg);
    const found = docs.find((d) => d.uri.toString() === uri.toString());
    if (found) return found;
    const doc = new TextDocument(uri, fs.readFileSync(uri.fsPath, 'utf8'));
    docs.push(doc); onOpen.fire(doc);
    return doc;
  },
  _addDoc(name, text, languageId) {
    const doc = new TextDocument(Uri.file('/virtual/' + name), text, languageId);
    docs.push(doc); onOpen.fire(doc);
    return doc;
  }
};

module.exports = {
  Position, Range, Selection, Uri, EndOfLine, window, workspace,
  languages: { async setTextDocumentLanguage(doc, id) { doc.languageId = id; return doc; } },
  TextEditorRevealType: { InCenterIfOutsideViewport: 2 },
  ThemeColor: class {}, ThemeIcon: class {},
  StatusBarAlignment: { Left: 1, Right: 2 },
  commands: { executeCommand: async () => {} }
};
