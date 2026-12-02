// Pawplay live view: shows what the code does while it's being written.
//  - Browser: the page from the recording, rendered live (its JavaScript runs, sealed off)
//  - Showcase: after the code, the page goes full screen and Pawplay plays with it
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
  const base = (f) => f.name.split('/').pop();
  return code.find((f) => /^(main|Main|Program|app|index)\./.test(base(f)) && !f.name.includes('/')) || code.find((f) => /^(main|Main|Program|app|index)\./.test(base(f))) || code[0] || null;
}

// ---------- terminal ----------
// Script format, one line per terminal line:
//   $ dotnet run          a command, typed out
//   Guess a number:       program output, printed
//   > {50}                {…} is typed by the "user" as input
//   \e[36mcyan\e[0m       colours (ANSI codes, written as \e[…m)
//   \e[2J                 on its own line: the program cleared the screen
const SGR16 = ['#7f848e', '#ff6b6b', '#7ee787', '#ffd866', '#6cb6ff', '#d2a8ff', '#56d4dd', '#e6e6e6'];
const SGR16B = ['#9aa0a6', '#ff8585', '#a6f0a6', '#ffe58a', '#8cc8ff', '#e2c2ff', '#7ee8f0', '#ffffff'];
function color256(n) {
  if (n < 8) return SGR16[n];
  if (n < 16) return SGR16B[n - 8];
  if (n >= 232) { const v = 8 + (n - 232) * 10; return `rgb(${v},${v},${v})`; }
  const i = n - 16, c = (k) => (k ? 55 + k * 40 : 0);
  return `rgb(${c(Math.floor(i / 36))},${c(Math.floor(i / 6) % 6)},${c(i % 6)})`;
}
function applySgr(state, params) {
  const p = params === '' ? [0] : params.split(';').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < p.length; i++) {
    const n = p[i];
    if (n === 0) { state.color = null; state.bold = false; }
    else if (n === 1) state.bold = true;
    else if (n === 22) state.bold = false;
    else if (n >= 30 && n <= 37) state.color = SGR16[n - 30];
    else if (n >= 90 && n <= 97) state.color = SGR16B[n - 90];
    else if (n === 39) state.color = null;
    else if (n === 38 && p[i + 1] === 5) { state.color = color256(p[i + 2] || 0); i += 2; }
    else if (n === 38 && p[i + 1] === 2) { state.color = `rgb(${p[i + 2] || 0},${p[i + 3] || 0},${p[i + 4] || 0})`; i += 4; }
    else if ((n === 48 || n === 58) && (p[i + 1] === 5 || p[i + 1] === 2)) i += p[i + 1] === 5 ? 2 : 4; // backgrounds are ignored
  }
}
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]|\p{Extended_Pictographic}/u;
const CLEAR_LINE = /^\s*\\e\[[23]J\s*$/;
export function parseScript(text) {
  const lines = [];
  const state = { color: null, bold: false };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    if (/^\$\s?/.test(raw)) { state.color = null; state.bold = false; lines.push({ cmd: true, parts: [{ in: true, text: raw.replace(/^\$\s?/, '') }] }); continue; }
    if (CLEAR_LINE.test(raw)) { lines.push({ cmd: false, clear: true, parts: [] }); continue; }
    // {…} is typed input; \{ \} \\ are literal characters; \e[…m changes colour
    const parts = [];
    let buf = '', inInput = false;
    const cut = () => { if (buf) parts.push(inInput ? { in: true, text: buf } : { in: false, text: buf, color: state.color, bold: state.bold }); buf = ''; };
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\\' && i + 1 < raw.length && '{}\\'.includes(raw[i + 1])) { buf += raw[++i]; continue; }
      if (ch === '\\' && raw[i + 1] === 'e' && raw[i + 2] === '[') {
        const m = /^\\e\[([0-9;]*)([A-Za-z])/.exec(raw.slice(i));
        if (m) { if (m[2] === 'm') { cut(); applySgr(state, m[1]); } i += m[0].length - 1; continue; }
      }
      if (!inInput && ch === '{') { cut(); inInput = true; continue; }
      if (inInput && ch === '}') { parts.push({ in: true, text: buf }); buf = ''; inInput = false; continue; }
      buf += ch;
    }
    if (buf || !parts.length) parts.push(inInput ? { in: true, text: buf } : { in: false, text: buf, color: state.color, bold: state.bold });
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
    if (ln.clear) { t += 450; steps.push({ li, clear: true, start: t }); t += 250; return; }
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
        // colour changes split a line into parts; only pause once the line's output is printed
        const next = ln.parts[pi + 1];
        if (!next || next.in) t += 70;
      }
    });
  });
  return { steps, duration: t + (lines.length ? 400 : 0) };
}

export class Terminal {
  constructor(script) { this.setScript(script); }
  setScript(script) {
    this.script = script || ''; this.lines = parseScript(this.script); this.plan = schedule(this.lines);
    // longest output line in columns (commands get the prompt too), capped so one huge line can't shrink everything
    this.widest = Math.min(140, this.lines.reduce((w, ln) => Math.max(w, (ln.cmd ? 12 : 0) + ln.parts.reduce((n, p) => n + [...p.text].reduce((k, ch) => k + (WIDE.test(ch) ? 2 : 1), 0), 0)), 0));
  }
  get duration() { return this.plan.duration; }
  get empty() { return !this.lines.length; }
  // visible text at time tau (ms since the terminal started)
  stateAt(tau) {
    const shown = this.lines.map(() => []);
    let typing = false, cursorLine = 0, from = 0;
    for (const st of this.plan.steps) {
      if (tau < st.start) break;
      if (st.clear) { from = st.li + 1; cursorLine = st.li; continue; }
      const part = this.lines[st.li].parts[st.pi];
      const n = st.perChar ? Math.min(st.len, Math.floor((tau - st.start) / st.perChar)) : st.len;
      shown[st.li].push({ in: part.in, cmd: this.lines[st.li].cmd, color: part.color, bold: part.bold, text: part.text.slice(0, n) });
      if (st.perChar && n < st.len) typing = true;
      cursorLine = st.li;
    }
    const lastIdx = shown.reduce((acc, l, i) => (l.length ? i : acc), -1);
    return { shown: lastIdx >= from ? shown.slice(from, lastIdx + 1) : [], cleared: from > 0, typing, cursorLine, done: tau >= this.plan.duration };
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
  let fontPx = Math.max(9, Math.round((env.fontSize || 24) * s));
  const padX = 20 * s, top = r.y + barH + 14 * s;
  // wide output (ASCII-art banners, tables) shrinks the text to fit instead of wrapping, down to ~55%
  ctx.font = `${fontPx}px ${MONO}`;
  const widest = term && !term.empty ? term.widest : 0;
  const fitCols = (r.w - padX * 2) / ctx.measureText('M').width;
  if (widest > fitCols) fontPx = Math.max(9, Math.round(fontPx * Math.max(0.55, fitCols / (widest + 1))));
  const lh = Math.round(fontPx * 1.5);
  ctx.font = `${fontPx}px ${MONO}`;
  const charW = ctx.measureText('M').width;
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
        const wide = WIDE.test(ch);
        if (col + (wide ? 2 : 1) > maxCols) { rows.push(row); row = []; col = 0; }
        row.push([ch, color, bold]); col++;
        if (wide) { row.push([' ', color, bold]); col++; } // emoji and CJK take two cells
      }
    };
    if (line[0] && line[0].cmd) push(prompt, theme.accent, true);
    for (const p of line) push(p.text, p.cmd ? fg : p.in ? (theme.tok.str || '#ffd27f') : p.color || 'rgba(230,230,230,0.82)', p.cmd || p.bold);
    rows.push(row);
  }
  if (st.done || (!st.shown.length && !st.cleared)) rows.push([...prompt].map((ch) => [ch, theme.accent, true]));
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

// Snapshot script injected into the running page: sends its current DOM (with canvas
// drawings and form values baked in) to Pawplay whenever something changes.
const SNAPSHOT_JS = `(function(){
  var ID = __PAWPLAY_ID__, timer = null, down = false;
  // copies the current frame of CSS animations/transitions onto the copy, so they show in the picture
  function bakeAnimations(clone) {
    var anims = document.getAnimations ? document.getAnimations() : [];
    if (!anims.length) return;
    var all = document.documentElement.querySelectorAll('*'), copy = clone.querySelectorAll('*');
    var index = new Map(); for (var i = 0; i < all.length; i++) index.set(all[i], i);
    anims.forEach(function(an){
      var el = an.effect && an.effect.target; if (!el || !index.has(el)) return;
      var c = copy[index.get(el)]; if (!c) return;
      var cs = getComputedStyle(el), props = {};
      try { (an.effect.getKeyframes() || []).forEach(function(k){ for (var p in k) if (['offset','easing','composite','computedOffset'].indexOf(p) < 0) props[p] = 1; }); } catch (e) {}
      if (an.transitionProperty) props[an.transitionProperty] = 1;
      var st = c.getAttribute('style') || '';
      for (var p in props) { var css = p.replace(/[A-Z]/g, function(m){ return '-' + m.toLowerCase(); }); st += ';' + css + ':' + cs.getPropertyValue(css); }
      c.setAttribute('style', st + ';animation:none;transition:none');
    });
  }
  function send(extra){
    try {
      var clone = document.documentElement.cloneNode(true);
      bakeAnimations(clone);
      var cs = document.querySelectorAll('canvas'), cd = clone.querySelectorAll('canvas');
      for (var i = 0; i < cs.length && i < cd.length; i++) {
        try { var im = document.createElement('img'); im.src = cs[i].toDataURL(); var r = cs[i].getBoundingClientRect();
          im.setAttribute('style', (cs[i].getAttribute('style') || '') + ';width:' + r.width + 'px;height:' + r.height + 'px');
          if (cs[i].id) im.id = cs[i].id; if (cs[i].className) im.className = cs[i].className; cd[i].replaceWith(im); } catch (e) {}
      }
      var fs = document.querySelectorAll('input,textarea,select'), fd = clone.querySelectorAll('input,textarea,select');
      for (var j = 0; j < fs.length && j < fd.length; j++) {
        var a = fs[j], b = fd[j];
        if (a.tagName === 'TEXTAREA') b.textContent = a.value;
        else if (a.tagName === 'SELECT') { for (var k = 0; k < b.options.length; k++) { if (k === a.selectedIndex) b.options[k].setAttribute('selected', ''); else b.options[k].removeAttribute('selected'); } }
        else if (a.type === 'checkbox' || a.type === 'radio') { if (a.checked) b.setAttribute('checked', ''); else b.removeAttribute('checked'); }
        else b.setAttribute('value', a.value);
      }
      var ss = clone.querySelectorAll('script'); for (var q = 0; q < ss.length; q++) ss[q].remove();
      // scrolled pages: the picture shows the whole page through a window at the scroll position,
      // so fixed things (navs, buttons) are pinned to where they really are on screen
      var se = document.scrollingElement || document.documentElement, sy = se.scrollTop || 0;
      if (sy > 0 || (se.scrollHeight || 0) > innerHeight + 1) {
        var all = document.body ? document.body.querySelectorAll('*') : [], copy = clone.querySelector('body') ? clone.querySelector('body').querySelectorAll('*') : [];
        for (var f = 0; f < all.length && f < 4000; f++) {
          var pos = getComputedStyle(all[f]).position;
          if (pos !== 'fixed' && pos !== 'sticky') continue;
          var rr = all[f].getBoundingClientRect(), cc = copy[f];
          if (!cc) continue;
          if (pos === 'fixed') cc.setAttribute('style', (cc.getAttribute('style') || '') + ';position:absolute;top:' + (rr.top + sy) + 'px;left:' + rr.left + 'px;width:' + rr.width + 'px;height:' + rr.height + 'px;bottom:auto;right:auto;margin:0;transform:none');
          else {
            // stuck sticky elements: nudge them down by how far they've been carried
            var nat = all[f].offsetTop, par = all[f].offsetParent, top = 0;
            while (par) { top += par.offsetTop; par = par.offsetParent; }
            var shift = (rr.top + sy) - (nat + top);
            if (shift) cc.setAttribute('style', (cc.getAttribute('style') || '') + ';position:relative;top:' + shift + 'px');
          }
        }
      }
      var msg = { pawplaySnapshot: true, id: ID, html: '<!DOCTYPE html>' + clone.outerHTML, scrollY: sy, docH: Math.max(se.scrollHeight || 0, innerHeight) };
      if (extra) for (var x in extra) msg[x] = extra[x];
      parent.postMessage(msg, '*');
    } catch (e) {}
  }
  // ---- showcase: Pawplay plays with the page ----
  function cssPath(el) {
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    var parts = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      var n = 1, sib = el; while ((sib = sib.previousElementSibling)) if (sib.tagName === el.tagName) n++;
      parts.unshift(el.tagName.toLowerCase() + ':nth-of-type(' + n + ')');
      if (el.parentElement && el.parentElement.id) { parts.unshift('#' + CSS.escape(el.parentElement.id)); break; }
      el = el.parentElement;
    }
    return parts.join(' > ') || 'body';
  }
  function candidates() {
    var out = [], els = document.body ? document.body.querySelectorAll('*') : [];
    for (var i = 0; i < els.length && i < 3000 && out.length < 24; i++) {
      var el = els[i], tag = el.tagName, r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      var st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.pointerEvents === 'none' || +st.opacity === 0) continue;
      var native = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|CANVAS|SUMMARY)$/.test(tag) || el.hasAttribute('onclick') || el.getAttribute('role') === 'button';
      var pointer = st.cursor === 'pointer' && !(el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer');
      if (!native && !pointer) continue;
      out.push({ sel: cssPath(el), tag: tag.toLowerCase(), type: (el.type || '').toLowerCase(), area: r.width * r.height, x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return out;
  }
  function target(a) {
    if (a.sel) {
      var list; try { list = document.querySelectorAll(a.sel); } catch (e) { return null; }
      var el = list[Math.min(list.length - 1, a.n || 0)]; if (!el) return null;
      var r = el.getBoundingClientRect();
      return { el: el, x: r.left + r.width * (a.fx == null ? 0.5 : a.fx), y: r.top + r.height * (a.fy == null ? 0.5 : a.fy) };
    }
    var x = a.x * innerWidth, y = a.y * innerHeight;
    return { el: document.elementFromPoint(x, y) || document.body, x: x, y: y };
  }
  function mouse(type, p) {
    var init = { bubbles: true, cancelable: true, composed: true, clientX: p.x, clientY: p.y, button: 0, buttons: down ? 1 : 0, view: window };
    var isPtr = type.indexOf('pointer') === 0;
    if (isPtr) { init.pointerId = 1; init.pointerType = 'mouse'; init.isPrimary = true; }
    try { p.el.dispatchEvent(isPtr ? new PointerEvent(type, init) : new MouseEvent(type, init)); } catch (e) {}
  }
  function act(a) {
    try {
      if (a.type === 'key') {
        var t = document.activeElement || document.body;
        ['keydown', 'keyup'].forEach(function(k){ t.dispatchEvent(new KeyboardEvent(k, { key: a.key, code: a.code || '', keyCode: a.keyCode || 0, which: a.keyCode || 0, bubbles: true, cancelable: true })); });
        return;
      }
      if (a.type === 'scroll') {
        var se = document.scrollingElement || document.documentElement;
        if (a.begin || !window.__ppScroll) {
          var from = se.scrollTop, to = from;
          if (a.dy != null) to = from + a.dy;
          else if (a.to === 'top') to = 0;
          else if (a.to === 'bottom') to = se.scrollHeight;
          else if (a.sel) { var el; try { el = document.querySelectorAll(a.sel)[a.n || 0]; } catch (e) {} if (el) to = el.getBoundingClientRect().top + from - 16; }
          to = Math.max(0, Math.min(se.scrollHeight - innerHeight, to));
          window.__ppScroll = { from: from, to: to };
        }
        var k = a.k, e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        se.style.scrollBehavior = 'auto';
        se.scrollTop = window.__ppScroll.from + (window.__ppScroll.to - window.__ppScroll.from) * e;
        if (a.k >= 1) window.__ppScroll = null;
        return;
      }
      if (a.type === 'char') {
        var f = document.activeElement;
        if (f && ('value' in f)) { f.value += a.ch; f.dispatchEvent(new InputEvent('input', { bubbles: true, data: a.ch, inputType: 'insertText' })); }
        var kc = a.ch.toUpperCase().charCodeAt(0);
        ['keydown', 'keyup'].forEach(function(k){ (f || document.body).dispatchEvent(new KeyboardEvent(k, { key: a.ch, keyCode: kc, which: kc, bubbles: true })); });
        return;
      }
      var p = target(a); if (!p) return;
      if (a.type === 'click' || a.type === 'press') {
        down = true; mouse('pointerdown', p); mouse('mousedown', p);
        if (p.el.focus && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(p.el.tagName)) p.el.focus();
      }
      if (a.type === 'move' || a.type === 'drag') { mouse('pointermove', p); mouse('mousemove', p); }
      if (a.type === 'click' || a.type === 'release') {
        down = false; mouse('pointerup', p); mouse('mouseup', p);
        if (a.type === 'click') mouse('click', p);
      }
      if (a.type === 'enter') { var e2 = document.activeElement || document.body; ['keydown', 'keyup'].forEach(function(k){ e2.dispatchEvent(new KeyboardEvent(k, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })); }); var form = e2.form; if (form) form.requestSubmit ? form.requestSubmit() : form.submit(); }
    } catch (e) {}
  }
  addEventListener('message', function(e){
    var d = e.data; if (!d || d.pawplayStep !== true || e.source !== parent) return;
    (d.actions || []).forEach(act);
    if (window.__pawplayAdvance) window.__pawplayAdvance(d.ms || 0);
    var rects = {};
    (d.q || []).forEach(function(a){ var p = target(a); if (p) rects[a.key] = [p.x, p.y]; });
    send({ step: d.step, rects: rects, cands: d.wantCands ? candidates() : null, keys: !!(window.__pawplayListens && (window.__pawplayListens.keydown || window.__pawplayListens.keyup)), vw: innerWidth, vh: innerHeight });
  });
  function soon(){ if (!timer) timer = setTimeout(function(){ timer = null; send(); }, 50); }
  new MutationObserver(soon).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  addEventListener('input', soon, true); addEventListener('change', soon, true); addEventListener('resize', soon);
  addEventListener('load', function(){ send(); });
  addEventListener('keydown', function(e){ if (e.key === 'Escape' && e.isTrusted) parent.postMessage({ pawplayEscape: true, id: ID }, '*'); }, true);
  setInterval(send, 350);
  send();
})();`;

// Runs first in the page. Forms run their submit handlers but never navigate away (this listener runs last),
// half-typed script errors are silenced, and it notes which events the page listens for.
const HEAD_JS = `addEventListener("submit",function(e){e.preventDefault()});addEventListener("error",function(e){e.preventDefault()},true);addEventListener("unhandledrejection",function(e){e.preventDefault()});(function(){var L=window.__pawplayListens={},o=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t){L[t]=1;return o.apply(this,arguments)};})();`;

// Export only: a virtual clock, so every video frame is exactly one frame of the page's time,
// however long the frame takes to render. Timers, requestAnimationFrame, Date, performance.now,
// Math.random (seeded) and CSS animations all follow it.
const VIRTUAL_CLOCK_JS = `(function(){
  var now = 0, seq = 0, timers = [], rafs = [], base = Date.now(), RD = Date;
  function D(){ var a = Array.prototype.slice.call(arguments); if (!(this instanceof D)) return new RD(base + now).toString(); return a.length ? new (Function.prototype.bind.apply(RD, [null].concat(a)))() : new RD(base + now); }
  D.prototype = RD.prototype; D.now = function(){ return base + now; }; D.parse = RD.parse; D.UTC = RD.UTC; window.Date = D;
  try { performance.now = function(){ return now; }; } catch (e) {}
  var seed = 1337; Math.random = function(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  window.setTimeout = function(fn, ms){ var a = Array.prototype.slice.call(arguments, 2); timers.push({ id: ++seq, at: now + Math.max(0, +ms || 0), fn: fn, a: a }); return seq; };
  window.setInterval = function(fn, ms){ var a = Array.prototype.slice.call(arguments, 2), every = Math.max(4, +ms || 0); timers.push({ id: ++seq, at: now + every, fn: fn, a: a, every: every }); return seq; };
  window.clearTimeout = window.clearInterval = function(id){ timers = timers.filter(function(t){ return t.id !== id; }); };
  window.requestAnimationFrame = function(fn){ rafs.push({ id: ++seq, fn: fn }); return seq; };
  window.cancelAnimationFrame = function(id){ rafs = rafs.filter(function(r){ return r.id !== id; }); };
  // smooth scrolling normally runs on the real clock; run it on this one instead
  var noSmooth = document.createElement('style'); noSmooth.textContent = '*{scroll-behavior:auto!important}';
  (document.head || document.documentElement).appendChild(noSmooth);
  var scrolling = null;
  function smoothTo(top){
    var se = document.scrollingElement || document.documentElement;
    scrolling = { from: se.scrollTop, to: Math.max(0, Math.min(se.scrollHeight - innerHeight, top)), start: now };
    function step(){ if (!scrolling) return; var k = Math.min(1, (now - scrolling.start) / 600), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; se.scrollTop = scrolling.from + (scrolling.to - scrolling.from) * e; if (k < 1) window.requestAnimationFrame(step); else scrolling = null; }
    window.requestAnimationFrame(step);
  }
  var oTo = window.scrollTo.bind(window), oBy = window.scrollBy.bind(window), oInto = Element.prototype.scrollIntoView;
  window.scrollTo = function(a, b){ if (a && typeof a === 'object' && a.behavior === 'smooth') smoothTo(a.top != null ? a.top : scrollY); else oTo(a, b); };
  window.scrollBy = function(a, b){ if (a && typeof a === 'object' && a.behavior === 'smooth') smoothTo(scrollY + (a.top || 0)); else oBy(a, b); };
  Element.prototype.scrollIntoView = function(o){ if (o && typeof o === 'object' && o.behavior === 'smooth') { var r = this.getBoundingClientRect(); smoothTo(scrollY + r.top - (o.block === 'center' ? (innerHeight - r.height) / 2 : 0)); } else oInto.call(this, o); };
  // links to #anchors scroll smoothly too
  document.addEventListener('click', function(e){ var a = e.target && e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return; var id = a.getAttribute('href').slice(1); var t = id ? document.getElementById(id) : null; if (t) { e.preventDefault(); smoothTo(scrollY + t.getBoundingClientRect().top); } else if (!id) { e.preventDefault(); smoothTo(0); } });
  window.__pawplayAdvance = function(ms){
    var end = now + Math.max(0, ms), guard = 0;
    while (guard++ < 20000) {
      var next = null; for (var i = 0; i < timers.length; i++) if (!next || timers[i].at < next.at || (timers[i].at === next.at && timers[i].id < next.id)) next = timers[i];
      if (!next || next.at > end) break;
      now = next.at;
      if (next.every) next.at += next.every; else timers.splice(timers.indexOf(next), 1);
      try { if (typeof next.fn === 'function') next.fn.apply(window, next.a); } catch (e) {}
    }
    now = end;
    var due = rafs; rafs = [];
    for (var j = 0; j < due.length; j++) { try { due[j].fn(now); } catch (e) {} }
    if (document.getAnimations) document.getAnimations().forEach(function(an){ try { if (!an.__pp) { an.__pp = 1; an.pause(); an.currentTime = 0; } an.currentTime = (an.currentTime || 0) + ms; } catch (e) {} });
  };
})();`;

export class BrowserPreview {
  constructor(opts = {}) {
    this.img = null; this.key = ''; this.pending = null; this.htmlName = 'index.html';
    this.runJs = opts.runJs !== false && typeof document !== 'undefined';
    this.frame = null; this.loadId = 0; this.loadedSource = null; this.snapshot = null; this.snapshotId = -1;
    this.lastLoadWall = -1e9; this.lastLoadModel = -1e9; this.reloadTimer = null; this.waiters = [];
    this.stepSeq = 0; this.stepWaiters = new Map(); this.lastStep = null; this.virtual = false;
    this.onMessage = (e) => {
      if (!this.frame || e.source !== this.frame.contentWindow) return;
      const d = e.data;
      if (d && d.pawplayEscape === true) { if (this.onEscape) this.onEscape(); return; }
      if (!d || d.pawplaySnapshot !== true || typeof d.html !== 'string' || d.id !== this.loadId) return;
      this.snapshot = d.html.slice(0, 4e6);
      this.snapshotId = d.id;
      this.snapshotScroll = { y: d.scrollY || 0, h: d.docH || 0 };
      if (d.step != null) {
        this.lastStep = d;
        const sw = this.stepWaiters.get(d.step);
        if (sw) { this.stepWaiters.delete(d.step); sw(d); }
      }
      const w = this.waiters; this.waiters = [];
      w.forEach((fn) => fn());
    };
  }

  static htmlIndex(model) {
    const idx = model.files.map((f, i) => [f, i]).filter(([f]) => /\.html?$/i.test(f.name));
    if (!idx.length) return -1;
    if (/\.html?$/i.test(model.files[model.active].name)) return model.active;
    const seen = idx.filter(([, i]) => model.seen[i]);
    return (seen[0] || idx[0])[1];
  }

  // the page as written so far, with the recording's CSS (and JS) files wired in
  pageDoc(model, withScripts) {
    const hi = BrowserPreview.htmlIndex(model);
    if (hi < 0) return null;
    this.htmlName = model.files[hi].name;
    const css = new Map(), js = new Map();
    model.files.forEach((f, i) => {
      if (/\.css$/i.test(f.name)) css.set(f.name.toLowerCase(), model.texts[i] || '');
      if (/\.m?js$/i.test(f.name)) js.set(f.name.toLowerCase(), model.texts[i] || '');
    });
    // links are relative to the HTML file's folder ("css/style.css", "../js/app.js", "/main.js")
    const htmlDir = this.htmlName.includes('/') ? this.htmlName.slice(0, this.htmlName.lastIndexOf('/')) : '';
    const resolve = (map, ref) => {
      const clean = (ref || '').split(/[?#]/)[0].trim();
      if (!clean || /^[a-z]+:|^\/\//i.test(clean)) return null;
      const parts = (clean.startsWith('/') ? [] : htmlDir.split('/').filter(Boolean));
      for (const seg of clean.split('/')) { if (!seg || seg === '.') continue; if (seg === '..') parts.pop(); else parts.push(seg); }
      const full = parts.join('/').toLowerCase();
      if (map.has(full)) return full;
      const base = full.split('/').pop();
      for (const k of map.keys()) if (k.split('/').pop() === base) return k;
      return null;
    };
    let src = model.texts[hi] || '';
    if (!/<body[\s>]/i.test(src)) src = `<body>${src}</body>`;
    const doc = new DOMParser().parseFromString(src, 'text/html');
    doc.querySelectorAll('iframe, video, audio, object, embed, noscript, base, meta[http-equiv]').forEach((n) => n.remove());
    doc.querySelectorAll('script').forEach((sc) => {
      if (!withScripts) { sc.remove(); return; }
      const srcAttr = sc.getAttribute('src');
      if (srcAttr) {
        const name = resolve(js, srcAttr);
        if (name) { sc.removeAttribute('src'); sc.textContent = js.get(name); } else sc.remove();
      }
    });
    const linked = new Set();
    doc.querySelectorAll('link').forEach((l) => {
      const href = /stylesheet/i.test(l.getAttribute('rel') || 'stylesheet') ? resolve(css, l.getAttribute('href')) : null;
      if (href) { const st = doc.createElement('style'); st.textContent = css.get(href); l.replaceWith(st); linked.add(href); }
      else l.remove();
    });
    for (const [name, text] of css) if (!linked.has(name)) { const st = doc.createElement('style'); st.textContent = text; doc.head.appendChild(st); }
    doc.querySelectorAll('img').forEach((im) => { const s0 = im.getAttribute('src') || ''; if (!s0.startsWith('data:')) im.setAttribute('src', PLACEHOLDER); });
    const base = doc.createElement('style');
    base.textContent = 'html{background:#fff;color:#111;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif}body{margin:8px}';
    doc.head.insertBefore(base, doc.head.firstChild);
    return doc;
  }

  // turn any HTML into well-formed XHTML that can be drawn as an image (scripts never run in images)
  static toXhtml(docOrHtml) {
    const doc = typeof docOrHtml === 'string' ? new DOMParser().parseFromString(docOrHtml, 'text/html') : docOrHtml;
    doc.querySelectorAll('script, iframe, object, embed').forEach((n) => n.remove());
    doc.querySelectorAll('img').forEach((im) => { const s0 = im.getAttribute('src') || ''; if (!s0.startsWith('data:')) im.setAttribute('src', PLACEHOLDER); });
    doc.querySelectorAll('[style]').forEach((el) => el.setAttribute('style', el.getAttribute('style').replace(/url\((?!["']?data:)[^)]*\)/g, 'none')));
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  // ---- the sandboxed page that actually runs ----
  ensureFrame(vw, vh) {
    if (!this.frame) {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-forms'); // no same-origin: the page can't reach Pawplay or your files (forms run their handlers, but never navigate: see HEAD_JS)
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:0;top:0;border:0;opacity:0;pointer-events:none;z-index:-1;background:#fff;transform-origin:0 0';
      document.body.appendChild(f);
      window.addEventListener('message', this.onMessage);
      this.frame = f;
    }
    if (!this.interacting) { this.frame.style.width = vw + 'px'; this.frame.style.height = vh + 'px'; }
    this.vw = vw; this.vh = vh;
  }

  load(source, virtual = false) {
    this.loadId++;
    this.loadedSource = source;
    this.virtual = virtual;
    this.lastLoadWall = performance.now();
    // the page is drawn bigger than its CSS size, so canvases get a matching pixel ratio and stay sharp
    const dpr = Math.max(1, Math.min(3, Math.round((this.dpr || 1) * 100) / 100));
    const quiet = `<script>${HEAD_JS}try{Object.defineProperty(window,'devicePixelRatio',{get:function(){return ${dpr}},configurable:true})}catch(e){}${virtual ? VIRTUAL_CLOCK_JS : ''}<\/script>`;
    source = /<head(\s[^>]*)?>/i.test(source) ? source.replace(/<head(\s[^>]*)?>/i, (m) => m + quiet) : quiet + source;
    const page = source.replace('</body>', `<script>${SNAPSHOT_JS.replace('__PAWPLAY_ID__', String(this.loadId))}<\/script></body>`);
    this.frame.srcdoc = /<\/body>/i.test(page) ? page : page + `<script>${SNAPSHOT_JS.replace('__PAWPLAY_ID__', String(this.loadId))}<\/script>`;
    const id = this.loadId;
    return new Promise((resolve) => {
      const done = () => resolve();
      this.waiters.push(done);
      setTimeout(() => { if (this.snapshotId !== id) resolve(); }, 1500);
    });
  }

  // a few ms more for a running page to settle (timers, animations) when exporting
  settle(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async currentXhtml(model, vw, vh, opts) {
    if (!this.runJs) { const d = this.pageDoc(model, false); return d ? BrowserPreview.toXhtml(d) : null; }
    const doc = this.pageDoc(model, true);
    if (!doc) return null;
    this.ensureFrame(vw, vh);
    const source = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
    if (source !== this.loadedSource && !this.interacting) {
      if (opts.wait) {
        // exporting: rerun the page at most every 400ms of recording time (and always at the end)
        if (opts.modelT - this.lastLoadModel >= 400 || opts.final || this.snapshotId < 0) {
          this.lastLoadModel = opts.modelT;
          // run the fresh page for a moment on the virtual clock, so animations have drawn something
          await this.load(source, true);
          await this.step(400, [], [], false);
        }
      } else if (performance.now() - this.lastLoadWall > 250) {
        this.load(source);
      } else if (!this.reloadTimer) {
        this.reloadTimer = setTimeout(() => { this.reloadTimer = null; }, 260);
      }
    }
    if (this.snapshot) {
      // (a previous run's picture is shown while a new one starts)
      if (this.snapXhtmlSrc !== this.snapshot) { this.snapXhtmlSrc = this.snapshot; this.snapXhtml = BrowserPreview.toXhtml(this.snapshot); }
      this.lastXhtmlFromSnapshot = this.snapXhtml;
      return this.snapXhtml;
    }
    return BrowserPreview.toXhtml(this.pageDoc(model, false));
  }

  // start (or await) a render of the current page at the given size
  update(model, w, h, phone, s = 1, opts = {}) {
    // page width in CSS pixels: phone-sized for narrow panes, otherwise sized to the pane so text stays readable
    const vw = opts.viewport ? opts.viewport.vw : phone ? 390 : Math.max(480, Math.min(1280, Math.round(w / s * 0.85)));
    const vh = opts.viewport ? opts.viewport.vh : Math.max(200, Math.round(vw * h / Math.max(1, w)));
    this.dpr = w / vw;
    return this.currentXhtml(model, vw, vh, opts).then((xhtml) => {
      if (xhtml == null) return null;
      const scr = (this.snapshotScroll && xhtml === this.lastXhtmlFromSnapshot) ? this.snapshotScroll : { y: 0, h: 0 };
      const key = `${w}x${h}|${vw}|${Math.round(scr.y)}|${Math.round(scr.h)}|${xhtml}`;
      if (key === this.key && this.img) return this.img;
      if (this.pending && this.pending.key === key) return this.pending.p;
      const page = fitToViewport(xhtml, vw, vh, w / vw);
      const sc = (this.snapshotScroll && xhtml === this.lastXhtmlFromSnapshot) ? this.snapshotScroll : { y: 0, h: 0 };
      const sy = Math.max(0, Math.round(sc.y)), docH = Math.max(vh, Math.round(sc.h), sy + vh);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w)}" height="${Math.round(h)}" viewBox="0 ${sy} ${vw} ${vh}"><foreignObject x="0" y="0" width="${vw}" height="${docH}">${page}</foreignObject></svg>`;
      const img = new Image();
      const p = new Promise((resolve) => {
        img.onload = () => { if (!this.pending || this.pending.key === key) { this.img = img; this.key = key; } resolve(img); };
        img.onerror = () => resolve(this.img); // half-typed markup that can't render: keep the last good frame
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      });
      this.pending = { key, p };
      p.then(() => { if (this.pending && this.pending.key === key) this.pending = null; });
      return p;
    });
  }

  // showcase: run the finished page fresh, at the full-screen size (virtual clock when exporting)
  startShowcase(model, vw, vh, virtual, dpr) {
    const doc = this.pageDoc(model, true);
    this.dpr = dpr || this.dpr;
    if (!doc) return Promise.resolve();
    this.ensureFrame(vw, vh);
    this.showcaseLoaded = true;
    this.lastStep = null;
    return this.load('<!DOCTYPE html>' + doc.documentElement.outerHTML, virtual).then(() => this.settle(virtual ? 5 : 60));
  }
  // do some actions in the page, move its clock on (virtual), and get a fresh picture back
  step(ms, actions, queries, wantCands) {
    if (!this.frame || !this.frame.contentWindow) return Promise.resolve(null);
    const id = ++this.stepSeq;
    const p = new Promise((resolve) => {
      this.stepWaiters.set(id, resolve);
      setTimeout(() => { if (this.stepWaiters.has(id)) { this.stepWaiters.delete(id); resolve(null); } }, 1500);
    });
    this.frame.contentWindow.postMessage({ pawplayStep: true, step: id, ms, actions, q: queries, wantCands }, '*');
    return p;
  }

  // put the real, running page on screen so it can be clicked (player only, while paused)
  showInteractive(cssRect) {
    if (!this.frame) return false;
    this.interacting = true;
    const scale = cssRect.w / this.vw;
    Object.assign(this.frame.style, { left: cssRect.x + 'px', top: cssRect.y + 'px', width: this.vw + 'px', height: Math.round(cssRect.h / scale) + 'px', transform: `scale(${scale})`, opacity: '1', pointerEvents: 'auto', zIndex: '20', boxShadow: '0 0 0 2px #21c7b4' });
    this.frame.tabIndex = 0;
    this.frame.focus();
    return true;
  }
  hideInteractive() {
    if (!this.frame) return;
    this.interacting = false;
    Object.assign(this.frame.style, { left: '0', top: '0', transform: '', opacity: '0', pointerEvents: 'none', zIndex: '-1', boxShadow: '', width: this.vw + 'px', height: this.vh + 'px' });
    this.frame.tabIndex = -1;
  }
  dispose() {
    if (this.frame) { window.removeEventListener('message', this.onMessage); this.frame.remove(); this.frame = null; }
  }
}

// The picture is drawn larger than the page (w px for a vw-wide page), and inside an SVG picture
// vh/vw units and @media sizes measure the picture, not the page. Rewrite them to the page's size.
function fitToViewport(xhtml, vw, vh, k) {
  const units = (css) => css.replace(/(-?\d*\.?\d+)(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/g, (m, n, u) => {
    const base = u.endsWith('h') ? vh : u.endsWith('w') ? vw : u === 'vmin' ? Math.min(vw, vh) : Math.max(vw, vh);
    return `${+(n * base / 100).toFixed(2)}px`;
  });
  const media = (css) => css.replace(/@media[^{]*\{/g, (q) => q.replace(/(\d*\.?\d+)px/g, (m, n) => `${+(n * k).toFixed(2)}px`));
  return xhtml
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, b) => a + media(units(css)) + b)
    .replace(/style="([^"]*)"/g, (m, css) => `style="${units(css)}"`);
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
  if (preview.img) {
    if (env.cover && preview.vw && preview.vh) {
      // the page is already laid out at its final size; show it filling the growing window
      const k = Math.max(body.w / preview.vw, body.h / preview.vh);
      const dw = preview.vw * k, dh = preview.vh * k;
      ctx.save(); ctx.beginPath(); ctx.rect(body.x, body.y, body.w, body.h); ctx.clip();
      ctx.drawImage(preview.img, body.x + (body.w - dw) / 2, body.y, dw, dh);
      ctx.restore();
    } else ctx.drawImage(preview.img, body.x, body.y, body.w, body.h);
  }
  ctx.restore();
}


// ---------- showcase ----------
// One step per line. Targets are CSS selectors (#buy, .card:nth-of-type(3), .card@2 for the 3rd match)
// or page positions (50% 40%).
//   click #cookie x10        click (10 times)
//   key ArrowUp x3           press a key        type #name Hello!    type into a field
//   drag 20% 50% to 80% 50%  drag the mouse     move 50% 50%         move the pointer
//   wait 1.5                 pause (seconds)    # comment
//   add "fast" to a click for quick taps (keypads): click #k-7 fast
const KEY_CODES = { Enter: 13, ' ': 32, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Escape: 27, Tab: 9, Backspace: 8 };
const KEY_LABELS = { ArrowLeft: '←', ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ' ': 'Space', Enter: 'Enter ⏎' };
function parseTarget(words) {
  // returns [target, wordsUsed]
  if (words.length >= 2 && /^-?\d+(\.\d+)?%$/.test(words[0]) && /^-?\d+(\.\d+)?%$/.test(words[1])) return [{ x: parseFloat(words[0]) / 100, y: parseFloat(words[1]) / 100 }, 2];
  if (!words.length) return [null, 0];
  let sel = words[0], n = 0;
  const m = /^(.*)@(\d+)$/.exec(sel);
  if (m) { sel = m[1]; n = +m[2]; }
  return [{ sel, n }, 1];
}
export function parseShowcase(text) {
  const actions = [];
  let t = 0, errors = 0;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const [cmd, ...rest] = line.split(/\s+/);
    const c = cmd.toLowerCase();
    let times = 1, every = null;
    // "fast": short pointer hops, for tapping through keypads and menus
    let travel = 650, settle = 350;
    if (rest.length && /^fast$/i.test(rest[rest.length - 1])) { rest.pop(); travel = 260; settle = 110; }
    const xm = rest.length && /^x(\d+)$/i.exec(rest[rest.length - 1]);
    if (xm) { times = Math.min(200, +xm[1]); rest.pop(); }
    if (c === 'wait' || c === 'pause') { t += Math.max(0, Math.min(60, parseFloat(rest[0]) || 1)) * 1000; continue; }
    if (c === 'click' || c === 'tap') {
      const [tg] = parseTarget(rest);
      if (!tg) { errors++; continue; }
      t += travel; // the pointer travels there first
      every = times > 1 ? Math.max(90, Math.min(260, 2200 / times)) : 0;
      if (travel < 650 && times > 1) every = Math.min(every, 140);
      for (let i = 0; i < times; i++) { actions.push(Object.assign({ type: 'click', t }, tg)); t += i < times - 1 ? every : 0; }
      t += settle;
      continue;
    }
    if (c === 'move' || c === 'hover') { const [tg] = parseTarget(rest); if (!tg) { errors++; continue; } t += 700; actions.push(Object.assign({ type: 'move', t }, tg)); t += 250; continue; }
    if (c === 'drag') {
      const [a, used] = parseTarget(rest);
      const r2 = rest.slice(used).filter((w) => w.toLowerCase() !== 'to');
      const [b] = parseTarget(r2);
      if (!a || !b) { errors++; continue; }
      t += 650; actions.push(Object.assign({ type: 'press', t }, a));
      const steps = 18;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const mid = a.sel || b.sel ? Object.assign({}, k < 1 ? a : b, { lerp: [a, b, k] }) : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        actions.push(Object.assign({ type: 'drag', t: t + i * 45 }, mid));
      }
      t += steps * 45 + 40; actions.push(Object.assign({ type: 'release', t }, b)); t += 350;
      continue;
    }
    if (c === 'key' || c === 'press') {
      let key = rest.join(' ') || 'Enter';
      if (/^space$/i.test(key)) key = ' ';
      const short = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', enter: 'Enter', esc: 'Escape', tab: 'Tab' }[key.toLowerCase()];
      if (short) key = short;
      t += 250;
      for (let i = 0; i < times; i++) { actions.push({ type: 'key', t, key, code: key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key, keyCode: KEY_CODES[key] || (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0) }); t += 280; }
      t += 120;
      continue;
    }
    if (c === 'type' || c === 'write') {
      const [tg, used] = parseTarget(rest);
      const words = rest.slice(used);
      const textToType = words.join(' ');
      if (!tg) { errors++; continue; }
      t += 650; actions.push(Object.assign({ type: 'click', t }, tg)); t += 300;
      for (const ch of textToType) { actions.push({ type: 'char', t, ch }); t += ch === ' ' ? 110 : 70 + ((ch.charCodeAt(0) * 37) % 60); }
      t += 300;
      continue;
    }
    if (c === 'scroll') {
      // scroll down|up|top|bottom|<px>|<selector> [seconds]
      const arg = (rest[0] || 'down').toLowerCase();
      let tg;
      if (/^-?\d+(\.\d+)?$/.test(arg)) tg = { dy: +arg };
      else if (arg === 'down') tg = { dy: 600 };
      else if (arg === 'up') tg = { dy: -600 };
      else if (arg === 'top' || arg === 'bottom') tg = { to: arg };
      else tg = { to: 'sel', sel: parseTarget([rest[0]])[0].sel, n: parseTarget([rest[0]])[0].n };
      const dur = Math.max(0.2, Math.min(6, parseFloat(rest[1]) || 0.9));
      const steps = Math.max(2, Math.round(dur * 30));
      t += 200;
      for (let i = 0; i <= steps; i++) actions.push(Object.assign({ type: 'scroll', t: t + Math.round(i * dur * 1000 / steps), k: i / steps, begin: i === 0 }, tg));
      t += dur * 1000 + 250;
      continue;
    }
    if (c === 'enter' || c === 'submit') { t += 250; actions.push({ type: 'enter', t }); t += 300; continue; }
    errors++;
  }
  return { actions, end: t, errors };
}

// auto: click through whatever looks clickable on the page (and press keys if the page listens for them)
export function autoShowcase(cands, listensKeys, seconds, vw, vh) {
  const lines = [];
  const budget = Math.max(3, seconds) * 1000;
  const sorted = (cands || []).slice(0, 16);
  const big = sorted.filter((c) => c.tag !== 'canvas' && c.tag !== 'input' && c.tag !== 'a').sort((a, b) => b.area - a.area)[0];
  const canvas = sorted.find((c) => c.tag === 'canvas');
  if (big && big.area > 0.06 * vw * vh) lines.push(`click ${big.sel} x8`);
  if (canvas) { lines.push(`click ${canvas.sel}`); lines.push('wait 0.6'); }
  for (const c of sorted) {
    if (c === big && big.area > 0.06 * vw * vh) continue;
    if (c.tag === 'a') continue;
    if (c.tag === 'canvas') continue;
    if (c.tag === 'input' && /^(text|search|email|)$/.test(c.type)) { lines.push(`type ${c.sel} Hello from Pawplay!`); continue; }
    if (c.tag === 'textarea') { lines.push(`type ${c.sel} Made with Pawplay`); continue; }
    if (c.tag === 'input' && /^(range|color|file|date|time)$/.test(c.type)) continue;
    lines.push(`click ${c.sel}`);
    lines.push('wait 0.3');
  }
  if (listensKeys) lines.push('key ArrowRight x3', 'key ArrowDown x3', 'key ArrowLeft x3', 'key ArrowUp x3', 'key Space x2');
  if (!lines.length) lines.push('move 50% 40%', 'wait 1', 'move 30% 60%', 'wait 1', 'move 70% 30%');
  const plan = parseShowcase(lines.join('\n'));
  plan.actions = plan.actions.filter((a) => a.t < budget - 400);
  plan.end = budget;
  return plan;
}

function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

// ---------- controller used by the player and the exporter ----------
export class LiveController {
  constructor(tape, model, settings) {
    this.tape = tape; this.model = model;
    this.browser = new BrowserPreview({ runJs: (settings || {})['live.runJs'] !== false });
    this.terminal = new Terminal((tape.terminal && tape.terminal.script) || '');
    this.apply(settings || {});
  }
  apply(settings) {
    this.settings = settings;
    this.mode = settings['live.mode'] || 'auto';
    this.shell = settings['live.shell'] || 'bash';
    this.fontSize = +settings['live.fontSize'] || 24;
    if (this.browser) this.browser.runJs = settings['live.runJs'] !== false;
    this.showMode = settings['showcase.mode'] || 'auto';
    this.showSecs = Math.max(3, Math.min(60, +settings['showcase.seconds'] || 8));
    this.buildShowPlan();
  }
  setShowcase(script) { this.tape.showcase = script; this.buildShowPlan(); }
  buildShowPlan() {
    const script = (this.tape.showcase || '').trim();
    this.showScripted = this.showMode === 'script' && !!script;
    this.showPlan = this.showScripted ? parseShowcase(script) : null;
    this.show = null; // restart the run
  }
  showOn() { return this.showMode !== 'off' && this.kind() === 'browser' && this.browser.runJs; }
  showStart() { return this.model.duration + 700; }
  showLength() { return SHOW_EXPAND + (this.showPlan ? this.showPlan.end + 1200 : this.showSecs * 1000) + 300; }
  // where the recording should switch to normal speed (terminal or showcase)
  slowFrom() {
    const k = this.kind();
    if (k === 'terminal' && !this.terminal.empty) return this.termStart() - 300;
    if (this.showOn()) return this.showStart();
    return null;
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
  extra() {
    if (this.kind() === 'terminal' && !this.terminal.empty) return this.terminal.duration + 800;
    if (this.showOn()) return 700 + this.showLength();
    return 0;
  }
  termStart() { return this.model.duration + 600; }

  // rect is known only at draw time; the renderer calls back with it
  frameOpts(t, waitList, info = {}) {
    const k = this.kind();
    if (!k) return null;
    if (k === 'browser' && this.showOn() && t >= this.showStart()) return this.showcaseOpts(t, waitList);
    if (this.browser.showcaseLoaded) { this.browser.showcaseLoaded = false; this.browser.loadedSource = null; this.show = null; }
    return {
      kind: k,
      draw: (ctx, r, env) => {
        const e = Object.assign({ shell: this.shell, fontSize: this.fontSize }, env);
        if (k === 'terminal') drawTerminal(ctx, r, e, this.terminal, t - this.termStart());
        else {
          const phone = r.w / r.h < 0.9;
          const p = this.browser.update(this.model, r.w, r.h - Math.round(58 * env.s), phone, env.s, { wait: !!waitList, modelT: t, final: info.final });
          if (waitList) waitList.push(p);
          this.lastBrowserRect = { x: r.x, y: r.y + Math.round(58 * env.s), w: r.w, h: r.h - Math.round(58 * env.s) };
          drawBrowser(ctx, r, e, this.browser);
        }
      }
    };
  }

  // the full-screen ending: grows the browser, runs the page, plays the steps, draws a pointer
  showcaseOpts(t, waitList) {
    const rel = t - this.showStart();
    const p = Math.max(0, Math.min(1, rel / SHOW_EXPAND));
    const actT = rel - SHOW_EXPAND - 300; // time on the step clock
    const virtual = !!waitList;
    const self = this;
    if (!this.show || actT < this.show.lastT - 1 || this.show.virtual !== virtual) this.show = { started: null, lastT: -Infinity, next: 0, rects: {}, plan: this.showPlan, virtual, keys: [], clicks: [] };
    const sh = this.show;
    const finish = (r) => { if (r && r.rects) Object.assign(sh.rects, r.rects); if (r && r.cands && !sh.plan) sh.plan = autoShowcase(r.cands, r.keys, self.showSecs, r.vw || 390, r.vh || 700); };
    return {
      kind: 'browser',
      showcase: { p, t: actT, sh, self },
      draw: (ctx, r, env, finalRect) => {
        const barH = Math.round(58 * env.s);
        const F = finalRect || r;
        const fb = { w: F.w, h: F.h - barH };
        const phone = fb.w / fb.h < 0.9;
        const vw = phone ? 390 : Math.max(480, Math.min(1440, Math.round(fb.w / env.s * 0.8)));
        const vh = Math.max(200, Math.round(vw * fb.h / Math.max(1, fb.w)));
        // 1) start the page fresh at its final size
        if (!sh.started) {
          sh.started = this.browser.startShowcase(this.model, vw, vh, virtual, fb.w / vw).then(() => this.browser.step(0, [], [], !sh.plan)).then(finish);
          if (waitList) waitList.push(sh.started);
        }
        // 2) steps due since the last frame, once per time
        if (actT > sh.lastT && sh.started) {
          const plan = sh.plan;
          const due = [];
          if (plan) while (sh.next < plan.actions.length && plan.actions[sh.next].t <= actT) due.push(plan.actions[sh.next++]);
          for (const a of due) {
            if (a.type === 'click') sh.clicks.push({ t: a.t, a });
            if (a.type === 'key') sh.keys.push({ t: a.t, label: KEY_LABELS[a.key] || a.key });
            if (a.type === 'scroll' && a.begin) sh.keys.push({ t: a.t, label: a.to === 'top' || (a.dy != null && a.dy < 0) ? 'Scroll ↑' : 'Scroll ↓' });
          }
          // ask where the next few targets are, so the pointer can head there
          const q = [];
          if (plan) for (let i = sh.next; i < plan.actions.length && q.length < 3; i++) { const a = plan.actions[i]; if (a.type === 'scroll') continue; if (a.sel || a.lerp) q.push(Object.assign({ key: i }, a.lerp ? a.lerp[a.lerp[2] < 0.5 ? 0 : 1] : a)); }
          const ms = sh.lastT === -Infinity ? 0 : Math.max(0, Math.min(250, actT - sh.lastT));
          const go = () => this.browser.step(virtual ? ms : 0, due.map((a) => (a.lerp ? lerpTarget(a, sh.rects) : a)), q, !sh.plan).then(finish);
          const stepP = sh.started.then(go);
          sh.lastT = actT;
          if (waitList) waitList.push(stepP.then(() => this.browser.update(this.model, fb.w, fb.h, false, env.s, { wait: true, viewport: { vw, vh }, modelT: t })));
        }
        this.browser.update(this.model, fb.w, fb.h, false, env.s, { wait: !!waitList, viewport: { vw, vh }, modelT: t });
        this.lastBrowserRect = { x: r.x, y: r.y + barH, w: r.w, h: r.h - barH };
        drawBrowser(ctx, r, Object.assign({ cover: true }, env), this.browser);
        // 3) the pointer, click ripples and keycaps (once the window is full size)
        if (p >= 1) drawShowcaseOverlay(ctx, this.lastBrowserRect, env, sh, actT, this.browser.vw || vw, this.browser.vh || vh);
      }
    };
  }
}

const SHOW_EXPAND = 900;

// a drag step aimed at elements: resolve to page coordinates from the latest rects
function lerpTarget(a) { const [s0, s1, k] = a.lerp; if (s0.sel || s1.sel) return k < 0.5 ? Object.assign({}, a, s0, { type: a.type, lerp: undefined }) : Object.assign({}, a, s1, { type: a.type, lerp: undefined }); return a; }

function pagePoint(a, rects, i, vw, vh) {
  if (!a) return null;
  if (a.sel || a.lerp) { const r = rects[i]; return r ? { x: r[0], y: r[1] } : null; }
  if (a.x != null) return { x: a.x * vw, y: a.y * vh };
  return null;
}

function drawShowcaseOverlay(ctx, body, env, sh, at, vw, vh) {
  const s = env.s;
  const plan = sh.plan;
  const toCanvas = (pt) => ({ x: body.x + pt.x / vw * body.w, y: body.y + pt.y / vh * body.h });
  // the pointer: rests at the last target, glides to the next one
  let pos = { x: vw * 0.5, y: vh * 0.78 };
  if (plan) {
    let prevI = -1, nextI = -1;
    for (let i = 0; i < plan.actions.length; i++) {
      const a = plan.actions[i];
      if (!/^(click|move|press|drag|release)$/.test(a.type)) continue;
      if (a.t <= at) prevI = i; else { nextI = i; break; }
    }
    if (prevI >= 0) { const pp = pagePoint(plan.actions[prevI], sh.rects, prevI, vw, vh); if (pp) { pos = pp; sh.lastPos = pp; } else if (sh.lastPos) pos = sh.lastPos; }
    if (nextI >= 0) {
      const a = plan.actions[nextI];
      const np = pagePoint(a, sh.rects, nextI, vw, vh);
      const lead = Math.min(550, a.t - (prevI >= 0 ? plan.actions[prevI].t : -600));
      const k = (at - (a.t - lead)) / Math.max(1, lead);
      if (np && k > 0) { const e = easeInOut(Math.min(1, k)); pos = { x: pos.x + (np.x - pos.x) * e, y: pos.y + (np.y - pos.y) * e }; }
    }
  }
  const c = toCanvas(pos);
  ctx.save();
  ctx.beginPath(); ctx.rect(body.x, body.y, body.w, body.h); ctx.clip();
  // ripples
  for (const cl of sh.clicks) {
    const age = at - cl.t;
    if (age < 0 || age > 520) continue;
    const rp = pagePoint(cl.a, sh.rects, plan.actions.indexOf(cl.a), vw, vh) || pos;
    const cc = toCanvas(rp);
    const k = age / 520;
    ctx.strokeStyle = `rgba(250, 208, 0, ${0.9 * (1 - k)})`; ctx.lineWidth = 5 * s * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(cc.x, cc.y, (10 + 46 * k) * s, 0, Math.PI * 2); ctx.stroke();
  }
  sh.clicks = sh.clicks.filter((cl) => at - cl.t < 600 && cl.t <= at + 1);
  // pointer (pressed = slightly smaller)
  const pressed = sh.clicks.some((cl) => at - cl.t >= 0 && at - cl.t < 110);
  const k = (pressed ? 0.86 : 1) * 1.25 * s;
  ctx.translate(c.x, c.y); ctx.scale(k, k);
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.lineTo(7.5, 23); ctx.lineTo(12.5, 34); ctx.lineTo(17.5, 32); ctx.lineTo(12.5, 21.5); ctx.lineTo(22, 21.5); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.lineWidth = 2; ctx.strokeStyle = '#111111'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  // keycaps along the bottom
  const recent = sh.keys.filter((kk) => at - kk.t >= 0 && at - kk.t < 700);
  sh.keys = sh.keys.filter((kk) => at - kk.t < 800 && kk.t <= at + 1);
  if (recent.length) {
    const kk = recent[recent.length - 1];
    const age = at - kk.t;
    const alpha = age < 80 ? age / 80 : age > 500 ? Math.max(0, 1 - (age - 500) / 200) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.round(30 * s)}px ${UI}`;
    const w = Math.max(70 * s, ctx.measureText(kk.label).width + 44 * s), h = 66 * s;
    const x = body.x + body.w / 2 - w / 2, y = body.y + body.h - h - 40 * s + (age < 120 ? 4 * s : 0);
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 18 * s;
    rr(ctx, x, y, w, h, 14 * s); ctx.fillStyle = 'rgba(20,20,28,0.88)'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2 * s; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(kk.label, x + w / 2, y + h / 2 + 1 * s);
    ctx.restore();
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
