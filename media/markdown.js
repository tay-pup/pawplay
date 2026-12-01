// Live-preview style Markdown for the Pawplay player and exports (like Pawmark):
// lines away from the cursor are drawn formatted; the cursor's line shows the raw Markdown.
import { tokenizeLine, langFor } from './highlight.js';

export function analyzeMarkdown(lines) {
  const meta = new Array(lines.length);
  let inFence = false, fenceLang = '';
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const fence = /^\s*(```|~~~)\s*([\w#+-]*)/.exec(l);
    if (fence) {
      if (!inFence) { inFence = true; fenceLang = fence[2] || ''; meta[i] = { type: 'fenceOpen', lang: fenceLang }; }
      else { inFence = false; meta[i] = { type: 'fenceClose' }; }
      continue;
    }
    if (inFence) { meta[i] = { type: 'code', lang: fenceLang }; continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) meta[i] = { type: 'heading', level: m[1].length, text: m[2] };
    else if (/^\s*\|.*\|\s*$/.test(l)) meta[i] = { type: /^\s*\|?\s*:?-{2,}/.test(l) && !/[^|\s:-]/.test(l) ? 'tableSep' : 'table' };
    else if ((m = /^(\s*)>\s?(.*)$/.exec(l))) meta[i] = { type: 'quote', indent: m[1].length, text: m[2] };
    else if ((m = /^(\s*)[-*+]\s+\[( |x|X)\]\s+(.*)$/.exec(l))) meta[i] = { type: 'task', indent: m[1].length, done: m[2] !== ' ', text: m[3] };
    else if ((m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l))) meta[i] = { type: 'list', indent: m[1].length, marker: m[2], text: m[3] };
    else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) meta[i] = { type: 'hr' };
    else meta[i] = { type: 'text' };
  }
  // table groups: shared column widths so rows line up
  for (let i = 0; i < lines.length; i++) {
    if (meta[i].type !== 'table' && meta[i].type !== 'tableSep') continue;
    let j = i;
    while (j < lines.length && (meta[j].type === 'table' || meta[j].type === 'tableSep')) j++;
    const widths = [];
    for (let k = i; k < j; k++) {
      if (meta[k].type !== 'table') continue;
      splitRow(lines[k]).forEach((c, n) => { widths[n] = Math.max(widths[n] || 3, plain(c).length); });
    }
    for (let k = i; k < j; k++) { meta[k].widths = widths; meta[k].header = k === i; meta[k].last = k === j - 1; }
    i = j - 1;
  }
  return meta;
}

function splitRow(l) { return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()); }
function plain(t) { return t.replace(/\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|==([^=]+)==|\[([^\]]+)\]\([^)]*\)/g, (...g) => g.slice(1, 6).find((x) => x !== undefined) || ''); }

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|==[^=]+==|\[[^\]]+\]\([^)]*\)|(?<![*\w])\*[^*\s][^*]*\*(?!\*)|~~[^~]+~~)/;

function rgba(hex, a) {
  const m = /^#([\da-f]{6})/i.exec(hex || '');
  if (!m) return `rgba(128,128,128,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// draw inline Markdown starting at x; returns the x where it ended
function drawInline(ctx, text, x, mid, env, size, weight, color, italic) {
  const { theme, mono } = env;
  const font = (w, it) => `${it ? 'italic ' : ''}${w} ${size}px ${mono}`;
  let rest = text;
  while (rest.length) {
    const m = INLINE.exec(rest);
    const before = m ? rest.slice(0, m.index) : rest;
    if (before) { ctx.font = font(weight, italic); ctx.fillStyle = color; ctx.fillText(before, x, mid); x += ctx.measureText(before).width; }
    if (!m) break;
    const tok = m[0];
    let inner, w = weight, it = italic, c = color, bg = null, under = false, strike = false;
    if (tok.startsWith('**')) { inner = tok.slice(2, -2); w = 'bold'; c = theme.tok.bold || color; }
    else if (tok.startsWith('__')) { inner = tok.slice(2, -2); under = true; }
    else if (tok.startsWith('`')) { inner = tok.slice(1, -1); c = theme.tok.str; bg = rgba(theme.dark ? '#ffffff' : '#000000', theme.dark ? 0.09 : 0.07); }
    else if (tok.startsWith('==')) { inner = tok.slice(2, -2); bg = rgba(theme.accent, 0.3); }
    else if (tok.startsWith('[')) { inner = tok.slice(1, tok.indexOf(']')); c = theme.tok.fn; under = true; }
    else if (tok.startsWith('~~')) { inner = tok.slice(2, -2); strike = true; c = rgba(color.startsWith('#') ? color : '#888888', 0.6); }
    else { inner = tok.slice(1, -1); it = true; }
    ctx.font = font(w, it);
    const tw = ctx.measureText(inner).width;
    if (bg) { ctx.fillStyle = bg; roundRect(ctx, x - 3, mid - size * 0.68, tw + 6, size * 1.36, 4); ctx.fill(); }
    ctx.fillStyle = c; ctx.fillText(inner, x, mid);
    if (under || strike) { ctx.fillRect(x, under ? mid + size * 0.55 : mid, tw, Math.max(1, size / 14)); }
    x += tw + (bg ? 6 : 0);
    rest = rest.slice(m.index + tok.length);
  }
  return x;
}

export function drawMarkdownLine(ctx, line, meta, env) {
  const { theme, codeX, codeW, y, lineH, mid, charW, fontPx, mono, xShift } = env;
  const x0 = codeX - xShift;
  const fg = theme.fg;
  switch (meta.type) {
    case 'heading': {
      const scale = [1.38, 1.24, 1.12, 1.05, 1, 1][meta.level - 1];
      const size = Math.round(fontPx * scale);
      drawInline(ctx, meta.text, x0, mid + (scale - 1) * fontPx * 0.12, env, size, 'bold', theme.tok.head);
      if (meta.level <= 2) { ctx.fillStyle = rgba(theme.dark ? '#ffffff' : '#000000', 0.1); ctx.fillRect(x0, y + lineH - 2, codeW, 1); }
      return;
    }
    case 'list': {
      const x = x0 + meta.indent * charW;
      ctx.font = `bold ${fontPx}px ${mono}`;
      ctx.fillStyle = theme.accent;
      const ordered = /\d/.test(meta.marker);
      ctx.fillText(ordered ? meta.marker : '•', x + (ordered ? 0 : charW * 0.35), mid);
      drawInline(ctx, meta.text, x + charW * (ordered ? meta.marker.length + 1 : 2), mid, env, fontPx, 'normal', fg);
      return;
    }
    case 'task': {
      const x = x0 + meta.indent * charW;
      const b = fontPx * 0.78;
      const top = mid - b / 2;
      ctx.lineWidth = Math.max(1.5, fontPx / 14);
      ctx.strokeStyle = theme.accent;
      roundRect(ctx, x, top, b, b, b * 0.22);
      if (meta.done) { ctx.fillStyle = theme.accent; ctx.fill(); ctx.strokeStyle = theme.bg; ctx.beginPath(); ctx.moveTo(x + b * 0.24, mid); ctx.lineTo(x + b * 0.43, mid + b * 0.2); ctx.lineTo(x + b * 0.78, mid - b * 0.22); ctx.stroke(); }
      else ctx.stroke();
      drawInline(ctx, meta.text, x + b + charW * 0.8, mid, env, fontPx, 'normal', meta.done ? rgba(fg.startsWith('#') ? fg : '#888888', 0.55) : fg);
      return;
    }
    case 'quote': {
      const x = x0 + meta.indent * charW;
      ctx.fillStyle = theme.accent; ctx.fillRect(x, y + 2, Math.max(3, fontPx / 7), lineH - 4);
      drawInline(ctx, meta.text, x + charW * 1.4, mid, env, fontPx, 'normal', rgba(fg.startsWith('#') ? fg : '#aaaaaa', 0.8), true);
      return;
    }
    case 'hr': {
      ctx.fillStyle = rgba(theme.dark ? '#ffffff' : '#000000', 0.18); ctx.fillRect(x0, mid, codeW, Math.max(1, fontPx / 16));
      return;
    }
    case 'fenceOpen':
    case 'fenceClose':
    case 'code': {
      const band = rgba(theme.dark ? '#ffffff' : '#000000', theme.dark ? 0.05 : 0.04);
      ctx.fillStyle = band;
      const r = 8;
      if (meta.type === 'fenceOpen') { roundTop(ctx, x0 - 10, y + lineH * 0.25, codeW + 10, lineH * 0.75 + 0.5, r); ctx.fill(); }
      else if (meta.type === 'fenceClose') { roundBottom(ctx, x0 - 10, y, codeW + 10, lineH * 0.75, r); ctx.fill(); }
      else ctx.fillRect(x0 - 10, y, codeW + 10, lineH + 0.5);
      if (meta.type === 'fenceOpen' && meta.lang) {
        ctx.font = `600 ${Math.round(fontPx * 0.62)}px ${mono}`;
        ctx.fillStyle = rgba(fg.startsWith('#') ? fg : '#999999', 0.5);
        ctx.textAlign = 'right'; ctx.fillText(meta.lang, x0 + codeW - 10, mid + lineH * 0.12); ctx.textAlign = 'left';
      }
      if (meta.type === 'code') {
        const lang = langFor('x.' + meta.lang, meta.lang);
        let col = 0;
        ctx.font = `${fontPx}px ${mono}`;
        for (const [text, cls] of tokenizeLine(line, lang, null).tokens) {
          ctx.fillStyle = theme.tok[cls] || fg;
          for (let q = 0; q < text.length; q++) if (text[q] !== ' ') ctx.fillText(text[q], x0 + (col + q) * charW, mid);
          col += text.length;
        }
      }
      return;
    }
    case 'table':
    case 'tableSep': {
      const widths = meta.widths || [];
      const pad = 1.2;
      const total = widths.reduce((a, w) => a + w + pad * 2, 0) * charW;
      const line1 = rgba(theme.dark ? '#ffffff' : '#000000', 0.12);
      if (meta.type === 'tableSep') {
        ctx.fillStyle = rgba(theme.accent, 0.6); ctx.fillRect(x0, mid, total, Math.max(1.5, fontPx / 12));
        return;
      }
      if (meta.header) { ctx.fillStyle = rgba(theme.accent, 0.12); ctx.fillRect(x0, y + 1, total, lineH - 1); }
      let x = x0;
      splitRow(line).forEach((cell, n) => {
        const w = (widths[n] || 3) + pad * 2;
        drawInline(ctx, cell, x + pad * charW, mid, env, fontPx, meta.header ? 'bold' : 'normal', meta.header ? theme.tok.head : fg);
        x += w * charW;
        if (n < widths.length - 1) { ctx.fillStyle = line1; ctx.fillRect(x, y + 3, 1, lineH - 6); }
      });
      if (!meta.header && !meta.last) { ctx.fillStyle = line1; ctx.fillRect(x0, y + lineH - 0.5, total, 1); }
      return;
    }
    default: {
      const ind = /^\s*/.exec(line)[0].length;
      drawInline(ctx, line.slice(ind), x0 + ind * charW, mid, env, fontPx, 'normal', fg);
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function roundTop(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h); ctx.closePath();
}
function roundBottom(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.closePath();
}
