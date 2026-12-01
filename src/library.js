'use strict';
const fs = require('fs');
const path = require('path');

const EXT_RE = /\.pawplay(\.json)?$/i;

function stamp(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function cappedDuration(events, maxIdle) {
  const cap = maxIdle > 0 ? maxIdle : Infinity;
  let prev = 0, acc = 0;
  events.forEach((ev, k) => { const gap = Math.max(0, ev.t - prev); acc += k === 0 ? Math.min(gap, 400) : Math.min(gap, cap); prev = ev.t; });
  return acc;
}

class Library {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.metaCache = new Map();
  }

  file(id) {
    const f = path.join(this.dir, path.basename(id));
    if (!EXT_RE.test(f)) throw new Error('Not a Pawplay recording.');
    return f;
  }

  list(maxIdle) {
    let names = [];
    try { names = fs.readdirSync(this.dir).filter((f) => EXT_RE.test(f)); } catch (_) { return []; }
    const items = [];
    for (const id of names) {
      const full = path.join(this.dir, id);
      let st;
      try { st = fs.statSync(full); } catch (_) { continue; }
      let meta = this.metaCache.get(id);
      if (!meta || meta.mtime !== st.mtimeMs || meta.maxIdle !== maxIdle) {
        try {
          const tape = JSON.parse(fs.readFileSync(full, 'utf8'));
          meta = {
            mtime: st.mtimeMs, maxIdle,
            name: tape.name || defaultName(tape),
            kind: tape.kind === 'auto' ? 'auto' : 'recording',
            duration: cappedDuration(tape.events || [], maxIdle),
            files: (tape.files || []).length === 1 ? tape.files[0].name : `${(tape.files || []).length} files`,
            created: tape.created ? new Date(tape.created) : new Date(st.mtimeMs)
          };
        } catch (_) { continue; }
        this.metaCache.set(id, meta);
      }
      items.push({ id, name: meta.name, kind: meta.kind, duration: meta.duration, files: meta.files, date: meta.created.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), sort: meta.created.getTime() });
    }
    return items.sort((a, b) => b.sort - a.sort);
  }

  load(id) { return validate(JSON.parse(fs.readFileSync(this.file(id), 'utf8'))); }

  save(tape) {
    const created = tape.created ? new Date(tape.created) : new Date();
    tape.created = created.toISOString();
    if (!tape.name) tape.name = defaultName(tape);
    let id = `${stamp(created)}${tape.kind === 'auto' ? '_auto' : ''}.pawplay`;
    let n = 1;
    while (fs.existsSync(path.join(this.dir, id))) id = `${stamp(created)}_${n++}.pawplay`;
    fs.writeFileSync(path.join(this.dir, id), JSON.stringify(tape));
    return id;
  }

  update(id, fn) {
    const tape = this.load(id);
    fn(tape);
    fs.writeFileSync(this.file(id), JSON.stringify(tape));
    this.metaCache.delete(path.basename(id));
  }

  remove(id) { fs.unlinkSync(this.file(id)); this.metaCache.delete(path.basename(id)); }

  importFile(src) {
    const tape = validate(JSON.parse(fs.readFileSync(src, 'utf8')));
    if (!tape.name) tape.name = path.basename(src).replace(EXT_RE, '');
    return this.save(tape);
  }
}

function validate(tape) {
  if (!tape || !Array.isArray(tape.events) || !Array.isArray(tape.files)) throw new Error('This file is not a Pawplay recording.');
  return tape;
}

function defaultName(tape) {
  const files = tape.files || [];
  const what = files.length === 1 ? files[0].name : files.length ? `${files[0].name} +${files.length - 1}` : 'Recording';
  return tape.kind === 'auto' ? `Auto · ${what}` : what;
}

module.exports = { Library, validate, cappedDuration };
