// Pawplay live view: shows what the code does while it's being written.
//  - Browser: HTML + CSS from the recording, rendered live (scripts don't run)
//  - Terminal: a scripted terminal that "runs" the program once the code is done
import { langFor } from './highlight.js';

const UI = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const MONO = '"Cascadia Code", "JetBrains Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", monospace';

export const RUN_COMMANDS = {
  python: (f) => `python ${f}`, js: (f) => (/\.ts$/.test(f) ? `npx tsx ${f}` : `node ${f}`), csharp: () => 'dotnet run', c: (f) => (/\.c$/.test(f) ? `gcc ${f} -o app && ./app` : `g++ ${f} -o app && ./app`),
  java: (f) => `java ${f}`, go: (f) => `go run ${f}`, rust: (f) => `rustc ${f} -o app && ./app`, ruby: (f) => `ruby ${f}`, php: (f) => `php ${f}`, lua: (f) => `lua ${f}`, shell: (f) => (/\.ps1$/.test(f) ? `pwsh ${f}` : `bash ${f}`)
};

export function defaultScript(tape) {
  const f = mainFile(tape);
  if (!f) return '';
  const lang = langFor(f.name, f.languageId);
  const cmd = RUN_COMMANDS[lang];
  return cmd ? `$ ${cmd(f.name)}\n` : '';
}

export function mainFile(tape) {
  const files = tape.files || [];
  const code = files.filter((f) => !/\.(md|txt|json|css|html?|xml|ya?ml)$/i.test(f.name));
  return code.find((f) => /\b(main|Main|Program|app|index)\b/.test(f.name)) || code[0] || null;
}

// ---------- terminal ----------
// Script format, one line per terminal line:
//   $ dotnet run          a command, typed out
//   Guess a number:       program output, printed
//   > {50}                {…} is typed by the "user" as input
export function parseScript(text) {
  const lines = [];
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    if (/^\$\s?/.test(raw)) { lines.push({ cmd: true, parts: [{ in: true, text: raw.replace(/^\$\s?/, '') }] }); continue; }
    // {…} is typed input; \{ \} \\ are literal characters
    const parts = [];
    let buf = '', inInput = false;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\\' && i + 1 < raw.length && '{}\\'.includes(raw[i + 1])) { buf += raw[++i]; continue; }
      if (!inInput && ch === '{') { if (buf) parts.push({ in: false, text: buf }); buf = ''; inInput = true; continue; }
      if (inInput && ch === '}') { parts.push({ in: true, text: buf }); buf = ''; inInput = false; continue; }
      buf += ch;
    }
    if (buf || !parts.length) parts.push({ in: inInput, text: buf });
    lines.push({ cmd: false, parts });
  }
  while (lines.length && !lines[lines.length - 1].cmd && lines[lines.length - 1].parts.every((p) => !p.text)) lines.pop();
  return lines;
}

// timings (ms) for a natural-looking terminal session
function schedule(lines) {
  const steps = []; // {line, part, start, perChar, len}
  let t = 0;
  lines.forEach((ln, li) => {
    if (ln.cmd) {
      t += 500;
      const text = ln.parts[0].text;
      steps.push({ li, pi: 0, start: t, perChar: 55, len: text.length });
      t += text.length * 55 + 450;
      return;
    }
    ln.parts.forEach((p, pi) => {
      if (p.in) {
        t += 600;
        steps.push({ li, pi, start: t, perChar: 140, len: p.text.length });
        t += p.text.length * 140 + 350;
      } else {
        steps.push({ li, pi, start: t, perChar: 0, len: p.text.length });
        t += 70;
      }
    });
  });
  return { steps, duration: t + (lines.length ? 400 : 0) };
}

export class Terminal {
  constructor(script) { this.setScript(script); }
  setScript(script) { this.script = script || ''; this.lines = parseScript(this.script); this.plan = schedule(this.lines); }
  get duration() { return this.plan.duration; }
  get empty() { return !this.lines.length; }
  // visible text at time tau (ms since the terminal started)
  stateAt(tau) {
    const shown = this.lines.map(() => []);
    let typing = false, cursorLine = 0;
    for (const st of this.plan.steps) {
      if (tau < st.start) break;
      const part = this.lines[st.li].parts[st.pi];
      const n = st.perChar ? Math.min(st.len, Math.floor((tau - st.start) / st.perChar)) : st.len;
      shown[st.li].push({ in: part.in, cmd: this.lines[st.li].cmd, text: part.text.slice(0, n) });
      if (st.perChar && n < st.len) typing = true;
      cursorLine = st.li;
    }
    const lastIdx = shown.reduce((acc, l, i) => (l.length ? i : acc), -1);
    return { shown: shown.slice(0, lastIdx + 1), typing, cursorLine, done: tau >= this.plan.duration };
  }
}

function drawTerminal(ctx, r, env, term, tau) {
  const { s, theme, frame, clock, shell } = env;
  const dark = true; // terminals look best dark, whatever the theme
  const bg = theme.dark ? shade(theme.bg, -0.25) : '#1e1e1e';
  const fg = '#e6e6e6';
  const radius = frame === 'window' ? Math.round(18 * s) : 0;
  ctx.save();
  if (frame === 'window') {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 60 * s; ctx.shadowOffsetY = 18 * s;
    rr(ctx, r.x, r.y, r.w, r.h, radius); ctx.fillStyle = bg; ctx.fill(); ctx.restore();
    rr(ctx, r.x, r.y, r.w, r.h, radius); ctx.clip();
  }
  ctx.fillStyle = bg; ctx.fillRect(r.x, r.y, r.w, r.h);
  // title bar
  const barH = Math.round(52 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(r.x, r.y, r.w, barH);
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(16 * s)}px ${UI}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(shell === 'powershell' ? '▸ PowerShell' : '▸ Terminal', r.x + 20 * s, r.y + barH / 2);
  ctx.fillStyle = theme.accent; ctx.fillRect(r.x, r.y + barH - 2 * s, r.w, Math.max(1, 2 * s));
  // body
  const fontPx = Math.max(9, Math.round((env.fontSize || 24) * s));
  const lh = Math.round(fontPx * 1.5);
  ctx.font = `${fontPx}px ${MONO}`;
  const charW = ctx.measureText('M').width;
  const padX = 20 * s, top = r.y + barH + 14 * s;
  const maxLines = Math.max(2, Math.floor((r.h - barH - 28 * s) / lh));
  const maxCols = Math.max(8, Math.floor((r.w - padX * 2) / charW));
  const prompt = shell === 'powershell' ? 'PS C:\\project> ' : '~/project $ ';
  // build wrapped visual rows
  const rows = [];
  const st = term && !term.empty ? term.stateAt(tau) : { shown: [], typing: false };
  for (const line of st.shown) {
    let row = [];
    let col = 0;
    const push = (text, color, bold) => {
      for (const ch of text) {
        if (col >= maxCols) { rows.push(row); row = []; col = 0; }
        row.push([ch, color, bold]); col++;
      }
    };
    if (line[0] && line[0].cmd) push(prompt, theme.accent, true);
    for (const p of line) push(p.text, p.cmd ? fg : p.in ? (theme.tok.str || '#ffd27f') : 'rgba(230,230,230,0.82)', p.cmd);
    rows.push(row);
  }
  if (st.done || !st.shown.length) rows.push([...prompt].map((ch) => [ch, theme.accent, true]));
  const first = Math.max(0, rows.length - maxLines);
  rows.slice(first).forEach((row, i) => {
    const y = top + i * lh + lh / 2;
    row.forEach(([ch, color, bold], c) => {
      if (ch === ' ') return;
      ctx.font = `${bold ? 'bold ' : ''}${fontPx}px ${MONO}`;
      ctx.fillStyle = color; ctx.fillText(ch, r.x + padX + c * charW, y);
    });
  });
  // cursor
  const lastRow = rows.length - 1 - first;
  const blink = st.typing || Math.floor(clock / 530) % 2 === 0;
  if (blink && lastRow >= 0) {
    const col = rows[rows.length - 1].length;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(r.x + padX + col * charW, top + lastRow * lh + lh * 0.18, Math.max(2, charW * 0.55), lh * 0.64);
  }
  ctx.restore();
  void dark;
}

// ---------- browser ----------
const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" rx="16" fill="#d9d4e8"/><g fill="#8f86a8"><ellipse cx="38" cy="52" rx="9" ry="11"/><ellipse cx="55" cy="38" rx="9" ry="12"/><ellipse cx="72" cy="38" rx="9" ry="12"/><ellipse cx="88" cy="52" rx="9" ry="11"/><path d="M63 58c-10 0-21 13-21 23 0 7 5 10 10 10 5 0 7-3 11-3s7 3 11 3c6 0 10-3 10-10 0-10-11-23-21-23z"/></g></svg>');

export class BrowserPreview {
  constructor() { this.img = null; this.key = ''; this.pending = null; this.htmlName = 'index.html'; }

  static htmlIndex(model) {
    const idx = model.files.map((f, i) => [f, i]).filter(([f]) => /\.html?$/i.test(f.name));
    if (!idx.length) return -1;
    if (/\.html?$/i.test(model.files[model.active].name)) return model.active;
    const seen = idx.filter(([, i]) => model.seen[i]);
    return (seen[0] || idx[0])[1];
  }

  buildXhtml(model) {
    const hi = BrowserPreview.htmlIndex(model);
    if (hi < 0) return null;
    this.htmlName = model.files[hi].name;
    const css = new Map();
    model.files.forEach((f, i) => { if (/\.css$/i.test(f.name)) css.set(f.name.toLowerCase(), model.texts[i] || ''); });
    let src = model.texts[hi] || '';
    if (!/<body[\s>]/i.test(src)) src = `<body>${src}</body>`;
    const doc = new DOMParser().parseFromString(src, 'text/html');
    doc.querySelectorAll('script, iframe, video, audio, object, embed, noscript').forEach((n) => n.remove());
    const linked = new Set();
    doc.querySelectorAll('link').forEach((l) => {
      const href = (l.getAttribute('href') || '').split(/[?#]/)[0].split('/').pop().toLowerCase();
      if (css.has(href)) { const st = doc.createElement('style'); st.textContent = css.get(href); l.replaceWith(st); linked.add(href); }
      else l.remove();
    });
    // a stylesheet being written before it's linked still shows, like a dev server would after linking
    for (const [name, text] of css) if (!linked.has(name)) { const st = doc.createElement('style'); st.textContent = text; doc.head.appendChild(st); }
    doc.querySelectorAll('img').forEach((im) => { const s0 = im.getAttribute('src') || ''; if (!s0.startsWith('data:')) im.setAttribute('src', PLACEHOLDER); });
    doc.querySelectorAll('[style]').forEach((el) => el.setAttribute('style', el.getAttribute('style').replace(/url\([^)]*\)/g, 'none')));
    const base = doc.createElement('style');
    base.textContent = 'html{background:#fff;color:#111;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif}body{margin:8px}';
    doc.head.insertBefore(base, doc.head.firstChild);
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  // start (or await) a render of the current HTML at the given size
  update(model, w, h, phone, s = 1) {
    const xhtml = this.buildXhtml(model);
    if (xhtml == null) return Promise.resolve(null);
    // page width in CSS pixels: phone-sized for narrow panes, otherwise sized to the pane so text stays readable
    const vw = phone ? 390 : Math.max(480, Math.min(1280, Math.round(w / s * 0.85)));
    const vh = Math.max(200, Math.round(vw * h / Math.max(1, w)));
    const key = `${w}x${h}|${vw}|${xhtml}`;
    if (key === this.key && this.img) return Promise.resolve(this.img);
    if (this.pending && this.pending.key === key) return this.pending.p;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}" viewBox="0 0 ${vw} ${vh}"><foreignObject x="0" y="0" width="${vw}" height="${vh}">${xhtml}</foreignObject></svg>`;
    const img = new Image();
    const p = new Promise((resolve) => {
      img.onload = () => { if (!this.pending || this.pending.key === key) { this.img = img; this.key = key; } resolve(img); };
      img.onerror = () => resolve(this.img); // half-typed markup that can't render: keep the last good frame
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
    this.pending = { key, p };
    p.then(() => { if (this.pending && this.pending.key === key) this.pending = null; });
    return p;
  }
}

function drawBrowser(ctx, r, env, preview) {
  const { s, theme, frame } = env;
  const radius = frame === 'window' ? Math.round(18 * s) : 0;
  ctx.save();
  if (frame === 'window') {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 60 * s; ctx.shadowOffsetY = 18 * s;
    rr(ctx, r.x, r.y, r.w, r.h, radius); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    rr(ctx, r.x, r.y, r.w, r.h, radius); ctx.clip();
  }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
  // browser chrome
  const barH = Math.round(58 * s);
  ctx.fillStyle = theme.dark ? '#2b2a33' : '#ececf1'; ctx.fillRect(r.x, r.y, r.w, barH);
  ctx.fillStyle = theme.dark ? '#1c1b22' : '#ffffff';
  const ax = r.x + 20 * s, aw = r.w - 40 * s, ah = Math.round(34 * s), ay = r.y + (barH - ah) / 2;
  rr(ctx, ax, ay, aw, ah, ah / 2); ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(15 * s)}px ${UI}`;
  ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.7)';
  ctx.fillText(`localhost:5500/${preview.htmlName}`, ax + 18 * s, ay + ah / 2);
  // live dot
  ctx.fillStyle = '#28c840'; ctx.beginPath(); ctx.arc(ax + aw - 18 * s, ay + ah / 2, 5 * s, 0, 7); ctx.fill();
  const body = { x: r.x, y: r.y + barH, w: r.w, h: r.h - barH };
  if (preview.img) ctx.drawImage(preview.img, body.x, body.y, body.w, body.h);
  ctx.restore();
}

// ---------- controller used by the player and the exporter ----------
export class LiveController {
  constructor(tape, model, settings) {
    this.tape = tape; this.model = model;
    this.browser = new BrowserPreview();
    this.terminal = new Terminal((tape.terminal && tape.terminal.script) || '');
    this.apply(settings || {});
  }
  apply(settings) {
    this.settings = settings;
    this.mode = settings['live.mode'] || 'auto';
    this.shell = settings['live.shell'] || 'bash';
    this.fontSize = +settings['live.fontSize'] || 24;
  }
  setScript(script) { this.terminal.setScript(script); }
  hasHtml() { return this.model.files.some((f) => /\.html?$/i.test(f.name)); }
  kind() {
    if (this.mode === 'off') return null;
    if (this.mode === 'browser') return this.hasHtml() ? 'browser' : null;
    if (this.mode === 'terminal') return 'terminal';
    if (this.hasHtml()) return 'browser';
    return this.terminal.empty ? null : 'terminal';
  }
  // extra time after the code finishes (terminal plays then)
  extra() { return this.kind() === 'terminal' && !this.terminal.empty ? this.terminal.duration + 800 : 0; }
  termStart() { return this.model.duration + 600; }

  // rect is known only at draw time; the renderer calls back with it
  frameOpts(t, waitList) {
    const k = this.kind();
    if (!k) return null;
    return {
      kind: k,
      draw: (ctx, r, env) => {
        const e = Object.assign({ shell: this.shell, fontSize: this.fontSize }, env);
        if (k === 'terminal') drawTerminal(ctx, r, e, this.terminal, t - this.termStart());
        else {
          const phone = r.w / r.h < 0.9;
          const p = this.browser.update(this.model, r.w, r.h - Math.round(58 * env.s), phone, env.s);
          if (waitList) waitList.push(p);
          drawBrowser(ctx, r, e, this.browser);
        }
      }
    };
  }
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function shade(hex, amt) {
  const m = /^#([\da-f]{6})/i.exec(hex || '');
  if (!m) return '#161616';
  const n = parseInt(m[1], 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.round(v * (1 + amt))));
  return `rgb(${c.join(',')})`;
}
