// Pawplay tape model: rebuilds the state of every file at any moment of a recording.
// Used by the player (scrubbing) and the exporter (frame-by-frame rendering).

export class TapeModel {
  constructor(tape, opts = {}) {
    this.tape = tape;
    this.files = tape.files.map((f) => ({ id: f.id, name: f.name, languageId: f.languageId || '', initial: f.initial || '' }));
    const cap = opts.maxIdle > 0 ? opts.maxIdle : Infinity;
    this.events = tape.events;
    this.times = new Array(this.events.length);
    let prev = 0, acc = 0;
    for (let k = 0; k < this.events.length; k++) {
      const ev = this.events[k];
      const gap = Math.max(0, ev.t - prev);
      acc += k === 0 ? Math.min(gap, 400) : Math.min(gap, cap);
      prev = ev.t;
      this.times[k] = acc;
    }
    this.duration = this.events.length ? this.times[this.events.length - 1] : 0;
    // when each file first shows up (the explorer flashes it in)
    this.firstSeen = this.files.map(() => Infinity);
    for (let k = 0; k < this.events.length; k++) { const fi = this.events[k].f || 0; if (this.firstSeen[fi] === Infinity) this.firstSeen[fi] = this.times[k]; }
    this.checkpointEvery = 250;
    this.checkpoints = [];
    this.reset();
    this.buildCheckpoints();
  }

  reset() {
    this.texts = this.files.map((f) => f.initial);
    this.versions = this.files.map(() => 0);
    this.lastEdit = this.files.map(() => -1e9);
    this.seen = this.files.map((f) => !!f.initial && false);
    this.active = this.events.length ? (this.events[0].f || 0) : 0;
    this.seen[this.active] = true;
    this.sel = [0, 0];
    this.sels = this.files.map(() => [0, 0]);
    this.idx = 0;
    this.now = 0;
  }

  snapshot() {
    return { idx: this.idx, texts: this.texts.slice(), active: this.active, sel: this.sel.slice(), sels: this.sels.map((s) => s.slice()), seen: this.seen.slice(), lastEdit: this.lastEdit.slice() };
  }

  restore(cp) {
    this.idx = cp.idx;
    this.texts = cp.texts.slice();
    this.active = cp.active;
    this.sel = cp.sel.slice();
    this.sels = cp.sels.map((s) => s.slice());
    this.seen = cp.seen.slice();
    this.lastEdit = cp.lastEdit.slice();
    this.versions = this.versions.map((v) => v + 1);
  }

  buildCheckpoints() {
    this.reset();
    this.checkpoints = [this.snapshot()];
    while (this.idx < this.events.length) {
      this.step();
      if (this.idx % this.checkpointEvery === 0) this.checkpoints.push(this.snapshot());
    }
    this.final = this.texts.slice();
    this.restore(this.checkpoints[0]);
    this.now = 0;
  }

  step() {
    const ev = this.events[this.idx];
    const f = ev.f || 0;
    if (f !== this.active) { this.sels[this.active] = this.sel; this.active = f; this.sel = this.sels[f] || [0, 0]; }
    this.seen[f] = true;
    if (ev.c && ev.c.length) {
      let text = this.texts[f];
      const changes = ev.c.length > 1 ? ev.c.slice().sort((a, b) => b[0] - a[0]) : ev.c;
      for (const [o, d, x] of changes) text = text.slice(0, o) + x + text.slice(o + d);
      this.texts[f] = text;
      this.versions[f]++;
      this.lastEdit[f] = this.times[this.idx];
    }
    if (ev.s) { this.sel = [ev.s[0], ev.s[1]]; this.sels[f] = this.sel; }
    this.idx++;
  }

  // move to time t (ms on the shortened timeline)
  seek(t) {
    if (t < this.now) {
      // jump back to the closest checkpoint at or before t
      let k = this.checkpoints.length - 1;
      while (k > 0 && this.times[this.checkpoints[k].idx - 1] > t) k--;
      this.restore(this.checkpoints[k]);
    }
    while (this.idx < this.events.length && this.times[this.idx] <= t) this.step();
    this.now = t;
  }

  // files that have appeared so far (for the tab bar)
  openFiles() {
    const out = [];
    this.files.forEach((f, i) => { if (this.seen[i]) out.push(i); });
    if (!out.includes(this.active)) out.push(this.active);
    return out;
  }
}

export function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
