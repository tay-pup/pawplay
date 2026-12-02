// The Sound tab: a timeline of audio clips under the player, and the clip controls in the side panel.
import { loadBuffer, peaks, mix, addClip, splitClip, removeClip, moveClip, trimClip, clipDuration, clipEnd, emptySound, RATE } from './audio.js';

const $ = (id) => document.getElementById(id);
const COLORS = ['#21c7b4', '#ff6aa2', '#ffb13d', '#7c8cff', '#4fd36b', '#c77dff', '#ff7b54', '#3ec7ff'];
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };

export class SoundEditor {
  // host: { video() -> { seconds, marks: [{t, label}] }, urlFor(file), ask(msg) -> Promise, save(sound), status(text) }
  constructor(host) {
    this.host = host;
    this.sound = emptySound();
    this.buffers = new Map();   // file -> AudioBuffer
    this.wave = new Map();      // file -> peaks
    this.errors = new Map();    // file -> message
    this.sel = null;
    this.playhead = 0;
    this.drag = null;
    this.preview = null;
    this.canvas = $('lane');
    this.bind();
  }

  load(sound) {
    this.sound = sound && sound.clips ? JSON.parse(JSON.stringify(sound)) : emptySound();
    if (this.sound.master == null) this.sound.master = 1;
    this.sel = null;
    this.stopPreview();
    for (const c of this.sound.clips) this.fetch(c.file);
    this.paintPanel();
    this.draw();
  }

  async fetch(file) {
    if (this.buffers.has(file) || this.errors.has(file)) return this.buffers.get(file);
    try {
      const buf = await loadBuffer(this.host.urlFor(file));
      this.buffers.set(file, buf);
      this.wave.set(file, peaks(buf, Math.min(4000, Math.ceil(buf.duration * 60))));
      // the stored length may be missing (just added) or a little off; trust the decoded file
      for (const c of this.sound.clips) if (c.file === file) { c.length = buf.duration; if (!c.out || c.out > buf.duration) c.out = buf.duration; }
    } catch (e) {
      this.errors.set(file, e.message);
    }
    this.paintPanel();
    this.draw();
    return this.buffers.get(file);
  }

  changed() {
    this.paintPanel();
    this.draw();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.host.save(JSON.parse(JSON.stringify(this.sound))), 300);
    if (this.preview) { const at = this.previewPos(); this.stopPreview(); this.playhead = at; this.startPreview(); }
  }

  clip(id = this.sel) { return this.sound.clips.find((c) => c.id === id) || null; }
  color(c) { return COLORS[Math.abs([...c.file].reduce((h, ch) => h * 31 + ch.charCodeAt(0) | 0, 7)) % COLORS.length]; }

  // ---------- adding ----------
  async add() {
    const files = await this.host.ask({ type: 'pickAudio' });
    if (!files || !files.length) return;
    let at = this.playhead;
    for (const f of files) {
      const c = addClip(this.sound, f.file, f.name, 0, at);
      this.sel = c.id;
      const buf = await this.fetch(f.file);
      if (!buf) { removeClip(this.sound, c.id); this.host.status(`${f.name}: ${this.errors.get(f.file)}`); continue; }
      c.length = c.out = buf.duration;
      // a long song gets trimmed to the video, with a gentle fade at the end
      const v = this.host.video();
      if (v && c.start + c.out > v.seconds) { c.out = Math.max(0.5, v.seconds - c.start); c.fadeOut = Math.min(2, c.out / 3); }
      at = clipEnd(c);
    }
    this.changed();
  }

  // ---------- panel ----------
  paintPanel() {
    const list = $('clipList');
    if (!list) return;
    list.innerHTML = '';
    if (!this.sound.clips.length) list.innerHTML = '<div class="empty">No sound yet. Add a song or a voice-over.</div>';
    for (const c of this.sound.clips) {
      const row = document.createElement('div');
      row.className = 'clip' + (c.id === this.sel ? ' on' : '') + (c.muted ? ' muted' : '');
      const err = this.errors.get(c.file);
      row.innerHTML = `<i class="dot" style="background:${this.color(c)}"></i><span class="nm"></span><span class="muted">${err ? '⚠' : fmt(c.start)}</span>`;
      row.querySelector('.nm').textContent = c.name;
      if (err) row.title = err;
      row.onclick = () => { this.sel = c.id; this.paintPanel(); this.draw(); };
      list.appendChild(row);
    }
    $('sndMaster').value = Math.round((this.sound.master ?? 1) * 100);
    $('sndMasterOut').textContent = `${$('sndMaster').value}%`;
    const c = this.clip();
    $('clipEdit').classList.toggle('hidden', !c);
    if (!c) return;
    $('clipName').textContent = c.name;
    if (document.activeElement !== $('clipStart')) $('clipStart').value = c.start.toFixed(1);
    $('clipVol').value = Math.round(c.volume * 100); $('clipVolOut').textContent = `${$('clipVol').value}%`;
    $('clipFi').max = $('clipFo').max = Math.max(0.1, Math.min(8, clipDuration(c))).toFixed(1);
    $('clipFi').value = c.fadeIn; $('clipFiOut').textContent = `${(+c.fadeIn).toFixed(1)} s`;
    $('clipFo').value = c.fadeOut; $('clipFoOut').textContent = `${(+c.fadeOut).toFixed(1)} s`;
    $('clipMute').innerHTML = c.muted ? '<i class="codicon codicon-unmute"></i> Unmute' : '<i class="codicon codicon-mute"></i> Mute';
  }

  bind() {
    $('sndAdd').onclick = $('sndAdd2').onclick = () => this.add();
    $('sndPlay').onclick = () => (this.preview ? this.stopPreview() : this.startPreview());
    $('sndMaster').oninput = (e) => { this.sound.master = +e.target.value / 100; this.changed(); };
    $('clipStart').onchange = (e) => { const c = this.clip(); if (c) { moveClip(this.sound, c.id, +e.target.value || 0, this.len()); this.changed(); } };
    $('clipVol').oninput = (e) => { const c = this.clip(); if (c) { c.volume = +e.target.value / 100; this.changed(); } };
    $('clipFi').oninput = (e) => { const c = this.clip(); if (c) { c.fadeIn = Math.min(+e.target.value, clipDuration(c) - c.fadeOut); this.changed(); } };
    $('clipFo').oninput = (e) => { const c = this.clip(); if (c) { c.fadeOut = Math.min(+e.target.value, clipDuration(c) - c.fadeIn); this.changed(); } };
    $('clipSplit').onclick = () => this.split();
    $('clipMute').onclick = () => { const c = this.clip(); if (c) { c.muted = !c.muted; this.changed(); } };
    $('clipDup').onclick = () => {
      const c = this.clip(); if (!c) return;
      const d = Object.assign({}, c, { id: `${c.id}d${Date.now().toString(36)}`, start: clipEnd(c) });
      this.sound.clips.push(d); this.sel = d.id; this.changed();
    };
    $('clipDel').onclick = () => this.remove();
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => this.down(e));
    cv.addEventListener('pointermove', (e) => this.move(e));
    cv.addEventListener('pointerup', (e) => this.up(e));
    cv.addEventListener('pointercancel', (e) => this.up(e));
    cv.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(); }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); this.split(); }
      if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.preview ? this.stopPreview() : this.startPreview(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const c = this.clip(); if (!c) return;
        e.preventDefault();
        moveClip(this.sound, c.id, c.start + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 0.1), this.len());
        this.changed();
      }
    });
    new ResizeObserver(() => this.draw()).observe(cv);
  }

  split() {
    const c = this.clip();
    const hit = c && this.playhead > c.start && this.playhead < clipEnd(c) ? c : this.sound.clips.find((x) => this.playhead > x.start && this.playhead < clipEnd(x));
    if (!hit) { this.host.status('Move the playhead over a clip to split it.'); return; }
    const right = splitClip(this.sound, hit.id, this.playhead);
    if (right) { this.sel = right.id; this.changed(); }
  }
  remove() { const c = this.clip(); if (!c) return; removeClip(this.sound, c.id); this.sel = null; this.changed(); }

  // ---------- timeline geometry ----------
  len() { const v = this.host.video(); return Math.max(1, v ? v.seconds : 10, ...this.sound.clips.map(clipEnd)); }
  geo() {
    const cv = this.canvas, dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    const pad = 10, rulerH = 22, top = rulerH + 24;
    return { W, H, dpr, pad, rulerH, top, sx: (W - pad * 2) / this.len() };
  }
  tx(t, g) { return g.pad + t * g.sx; }
  rows() {
    // overlapping clips get their own rows
    const rows = [], out = new Map();
    for (const c of [...this.sound.clips].sort((a, b) => a.start - b.start)) {
      let r = rows.findIndex((end) => end <= c.start + 0.001);
      if (r < 0) { r = rows.length; rows.push(0); }
      rows[r] = clipEnd(c); out.set(c.id, r);
    }
    return { map: out, count: Math.max(1, rows.length) };
  }
  hit(x, y) {
    const g = this.geo(), rows = this.rows();
    const rh = (g.H - g.top - 6) / rows.count;
    for (const c of [...this.sound.clips].reverse()) {
      const r = rows.map.get(c.id), y0 = g.top + r * rh;
      const x0 = this.tx(c.start, g), x1 = this.tx(clipEnd(c), g);
      if (y >= y0 && y <= y0 + rh - 3 && x >= x0 - 6 && x <= x1 + 6) {
        const edge = x - x0 < 7 ? 'start' : x1 - x < 7 ? 'end' : null;
        return { c, edge };
      }
    }
    return null;
  }

  down(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    this.canvas.focus();
    const h = y > this.geo().rulerH ? this.hit(x, y) : null;
    if (h) {
      this.sel = h.c.id;
      this.drag = { id: h.c.id, edge: h.edge, x0: x, start0: h.c.start, moved: false };
      this.canvas.setPointerCapture(e.pointerId);
      this.paintPanel();
    } else {
      const g = this.geo();
      this.playhead = Math.max(0, Math.min(this.len(), (x - g.pad) / g.sx));
      this.drag = { playhead: true };
      this.canvas.setPointerCapture(e.pointerId);
      if (this.preview) { this.stopPreview(); this.startPreview(); }
    }
    this.draw();
  }
  move(e) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const g = this.geo();
    if (!this.drag) {
      const h = y > g.rulerH ? this.hit(x, y) : null;
      this.canvas.style.cursor = h ? (h.edge ? 'ew-resize' : 'grab') : 'text';
      return;
    }
    const t = Math.max(0, (x - g.pad) / g.sx);
    if (this.drag.playhead) { this.playhead = Math.min(this.len(), t); this.draw(); return; }
    this.drag.moved = true;
    const snap = (v) => {
      // snap to the markers, the playhead and other clips' edges
      const targets = [0, this.playhead, ...((this.host.video() || {}).marks || []).map((m) => m.t), ...this.sound.clips.filter((c) => c.id !== this.drag.id).flatMap((c) => [c.start, clipEnd(c)])];
      for (const s of targets) if (Math.abs((s - v) * g.sx) < 7) return s;
      return v;
    };
    if (this.drag.edge) trimClip(this.sound, this.drag.id, this.drag.edge, snap(t));
    else {
      const c = this.clip(this.drag.id);
      let start = this.drag.start0 + (x - this.drag.x0) / g.sx;
      const s1 = snap(start), s2 = snap(start + clipDuration(c)) - clipDuration(c);
      start = s1 !== start ? s1 : s2;
      moveClip(this.sound, this.drag.id, start, this.len());
      this.canvas.style.cursor = 'grabbing';
    }
    this.paintPanel();
    this.draw();
  }
  up() {
    if (this.drag && this.drag.moved) this.changed();
    this.drag = null;
  }

  // ---------- preview ----------
  async startPreview() {
    const len = this.len();
    for (const c of this.sound.clips) await this.fetch(c.file);
    const buf = await mix(this.sound, this.buffers, len);
    this.actx = this.actx || new AudioContext({ sampleRate: RATE });
    if (this.actx.state === 'suspended') await this.actx.resume();
    const src = this.actx.createBufferSource();
    src.buffer = buf;
    src.connect(this.actx.destination);
    const from = Math.min(this.playhead, len - 0.05);
    src.start(0, from);
    this.preview = { src, from, at: this.actx.currentTime };
    src.onended = () => { if (this.preview && this.preview.src === src) { this.playhead = this.previewPos(); this.preview = null; this.paintPlay(); this.draw(); } };
    this.paintPlay();
    const tick = () => { if (!this.preview) return; this.draw(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  previewPos() { return this.preview ? this.preview.from + (this.actx.currentTime - this.preview.at) : this.playhead; }
  stopPreview() {
    if (!this.preview) return;
    const p = this.preview; this.preview = null;
    this.playhead = Math.min(this.len(), p.from + (this.actx.currentTime - p.at));
    try { p.src.stop(); } catch (_) { /* already stopped */ }
    this.paintPlay();
    this.draw();
  }
  paintPlay() { $('sndPlay').innerHTML = this.preview ? '<i class="codicon codicon-debug-stop"></i> Stop' : '<i class="codicon codicon-play"></i> Preview'; }

  // ---------- drawing ----------
  draw() {
    const cv = this.canvas;
    if (!cv || !cv.clientWidth) return;
    // grow with stacked clips
    const want = Math.max(124, 52 + this.rows().count * 34) + 'px';
    if (cv.style.height !== want) cv.style.height = want;
    const g = this.geo();
    cv.width = Math.round(g.W * g.dpr); cv.height = Math.round(g.H * g.dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    const css = getComputedStyle(document.body);
    const fg = css.getPropertyValue('--pp-fg').trim() || '#ccc';
    const muted = css.getPropertyValue('--pp-muted').trim() || '#888';
    const accent = css.getPropertyValue('--pp-accent').trim() || '#21c7b4';
    const len = this.len(), v = this.host.video();
    ctx.font = '10.5px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    // video length band
    if (v) { ctx.fillStyle = 'rgba(127,127,127,0.10)'; ctx.fillRect(this.tx(0, g), g.rulerH, v.seconds * g.sx, g.H - g.rulerH); }
    // ruler
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => s * g.sx > 46) || 7200;
    ctx.fillStyle = muted; ctx.strokeStyle = muted; ctx.globalAlpha = 0.8;
    for (let s = 0; s <= len + 0.001; s += step) {
      const x = this.tx(s, g);
      ctx.fillRect(x, g.rulerH - 6, 1, 6);
      ctx.fillText(`${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, x + 3, 9);
    }
    ctx.globalAlpha = 1;
    // markers (cards, code done, end card)
    let labelEnd = -1e9, row = 0;
    for (const m of (v && v.marks) || []) {
      const x = this.tx(m.t, g);
      ctx.strokeStyle = muted; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x + 0.5, g.rulerH); ctx.lineTo(x + 0.5, g.H); ctx.stroke(); ctx.setLineDash([]);
      // labels that would collide drop to a second line
      row = x + 4 < labelEnd ? 1 - row : 0;
      const lx = Math.min(x + 4, g.W - ctx.measureText(m.label).width - 4);
      ctx.fillStyle = muted; ctx.fillText(m.label, lx, g.rulerH + 7 + row * 10);
      labelEnd = Math.max(labelEnd, lx + ctx.measureText(m.label).width + 6);
    }
    // clips
    const rows = this.rows();
    const rh = (g.H - g.top - 6) / rows.count;
    for (const c of this.sound.clips) {
      const r = rows.map.get(c.id);
      const x0 = this.tx(c.start, g), w = Math.max(3, clipDuration(c) * g.sx), y0 = g.top + r * rh, h = rh - 3;
      const col = this.color(c);
      ctx.save();
      ctx.globalAlpha = c.muted ? 0.35 : 1;
      ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 5);
      ctx.fillStyle = col + '40'; ctx.fill();
      ctx.clip();
      // waveform of the trimmed part
      const pk = this.wave.get(c.file);
      if (pk && c.length) {
        const n = pk.length / 2;
        ctx.fillStyle = col;
        const mid = y0 + h / 2 + 5, amp = (h - 14) / 2 * Math.min(1.6, c.volume || 1);
        for (let px = 0; px < w; px += 2) {
          const srcT = c.in + px / g.sx;
          const i = Math.floor(srcT / c.length * n);
          if (i < 0 || i >= n) continue;
          // fades shape the waveform too
          const local = px / g.sx;
          let f = 1;
          if (c.fadeIn > 0 && local < c.fadeIn) f = local / c.fadeIn;
          const tail = clipDuration(c) - local;
          if (c.fadeOut > 0 && tail < c.fadeOut) f = Math.min(f, tail / c.fadeOut);
          const lo = pk[i * 2] * amp * f, hi = pk[i * 2 + 1] * amp * f;
          ctx.fillRect(x0 + px, mid - hi, 1.5, Math.max(1, hi - lo));
        }
      } else if (this.errors.get(c.file)) {
        ctx.fillStyle = '#f14c4c'; ctx.fillText('⚠ ' + this.errors.get(c.file), x0 + 6, y0 + h / 2);
      }
      // fade ramps
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
      if (c.fadeIn > 0) { ctx.beginPath(); ctx.moveTo(x0, y0 + h); ctx.lineTo(x0 + c.fadeIn * g.sx, y0 + 2); ctx.stroke(); }
      if (c.fadeOut > 0) { ctx.beginPath(); ctx.moveTo(x0 + w - c.fadeOut * g.sx, y0 + 2); ctx.lineTo(x0 + w, y0 + h); ctx.stroke(); }
      ctx.fillStyle = fg; ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(c.name + (c.volume !== 1 ? `  ${Math.round(c.volume * 100)}%` : ''), x0 + 6, y0 + 8);
      ctx.restore();
      ctx.lineWidth = c.id === this.sel ? 2 : 1;
      ctx.strokeStyle = c.id === this.sel ? accent : col;
      ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 5); ctx.stroke();
      if (c.id === this.sel) { ctx.fillStyle = accent; ctx.fillRect(x0 - 1, y0 + h / 2 - 8, 3, 16); ctx.fillRect(x0 + w - 2, y0 + h / 2 - 8, 3, 16); }
    }
    if (!this.sound.clips.length) {
      ctx.fillStyle = muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Add audio to give your video a sound track', g.W / 2, g.top + (g.H - g.top) / 2 - 4);
      ctx.textAlign = 'left';
    }
    // playhead
    const ph = this.preview ? this.previewPos() : this.playhead;
    const x = this.tx(ph, g);
    ctx.fillStyle = accent; ctx.fillRect(x - 1, 0, 2, g.H);
    ctx.beginPath(); ctx.moveTo(x - 5, 0); ctx.lineTo(x + 5, 0); ctx.lineTo(x, 7); ctx.fill();
    $('laneInfo').textContent = v ? `Video ${fmt(v.seconds)} at ${v.speedLabel} · playhead ${fmt(ph)}` : '';
  }
}
