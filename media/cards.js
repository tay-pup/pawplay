// Intro and outro cards for exported videos.
import { langFor } from './highlight.js';

const UI = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const LANG_NAMES = { csharp: 'C#', js: 'JavaScript', python: 'Python', java: 'Java', c: 'C / C++', go: 'Go', rust: 'Rust', php: 'PHP', ruby: 'Ruby', lua: 'Lua', shell: 'Shell', sql: 'SQL', json: 'JSON', css: 'CSS', html: 'HTML', markdown: 'Markdown' };
const LANG_COLORS = { csharp: '#9b4f96', js: '#f1e05a', python: '#3572a5', java: '#b07219', c: '#5c6bc0', go: '#00add8', rust: '#dea584', php: '#4f5d95', ruby: '#cc342d', json: '#cbcb41', css: '#563d7c', html: '#e34c26', markdown: '#519aba', shell: '#89e051', sql: '#e38c00', lua: '#000080' };

const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// ---------- card settings ----------
// Style presets: two background colours, an accent, and whether text on top should be light.
export const CARD_STYLES = {
  theme: null, // follows the video's theme
  midnight: { bg: ['#0f1024', '#2a1650'], accent: '#21c7b4', dark: true },
  sunset: { bg: ['#ff5f6d', '#ffc371'], accent: '#ffffff', dark: true },
  neon: { bg: ['#05010f', '#120a2e'], accent: '#39ffb5', dark: true },
  ocean: { bg: ['#0b3d91', '#1fb6c9'], accent: '#ffe066', dark: true },
  candy: { bg: ['#ff9ad5', '#a18cff'], accent: '#ffffff', dark: true },
  paper: { bg: ['#fbf7ef', '#efe6d6'], accent: '#e0357c', dark: false },
};
export const CARD_DEFAULTS = {
  'cards.intro': true, 'cards.outro': true,
  'cards.introTitle': '', 'cards.introSubtitle': '', 'cards.introChips': true, 'cards.introSeconds': 2.4,
  'cards.outroTitle': '', 'cards.outroSubtitle': '', 'cards.outroCta': '', 'cards.handle': '', 'cards.outroLogo': true, 'cards.outroSeconds': 2.8,
  'cards.style': 'theme', 'cards.color1': '#1b1446', 'cards.color2': '#5a2ca0', 'cards.accent': '#21c7b4',
  'cards.pattern': 'paws', 'cards.animation': 'rise',
};
const get = (settings, k) => (settings && settings[k] !== undefined && settings[k] !== null ? settings[k] : CARD_DEFAULTS[k]);
const clampSec = (v, d) => Math.max(1, Math.min(8, +v || d));

function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return false;
  const n = parseInt(m[1], 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

// colours for both cards
export function cardStyle(settings, theme) {
  const name = get(settings, 'cards.style');
  let st;
  if (name === 'custom') {
    const c1 = get(settings, 'cards.color1'), c2 = get(settings, 'cards.color2');
    st = { bg: [c1, c2], accent: get(settings, 'cards.accent'), dark: !(isLight(c1) && isLight(c2)) };
  } else st = CARD_STYLES[name] || { bg: theme.outer, accent: '#21c7b4', dark: theme.dark };
  return Object.assign({ pattern: get(settings, 'cards.pattern'), animation: get(settings, 'cards.animation'), text: st.dark ? '#ffffff' : '#141414' }, st);
}

// everything the exporter needs about the cards; intro/outro are null when switched off
export function buildCards(settings, tape, theme, overrides = {}) {
  const s = Object.assign({}, settings, overrides);
  const style = cardStyle(s, theme);
  return {
    intro: get(s, 'cards.intro') !== false ? Object.assign(introInfo(tape, s), { style }) : null,
    outro: get(s, 'cards.outro') !== false ? Object.assign(outroInfo(s), { style }) : null,
    introSeconds: clampSec(get(s, 'cards.introSeconds'), 2.4),
    outroSeconds: clampSec(get(s, 'cards.outroSeconds'), 2.8),
  };
}

export function introInfo(tape, settings) {
  const files = tape.files || [];
  const langs = [...new Set(files.map((f) => langFor(f.name, f.languageId)).filter((l) => LANG_NAMES[l]))];
  const custom = (get(settings, 'cards.introTitle') || '').trim() || ((settings && settings['view.title']) || '').trim();
  const name = (tape.name || '').replace(/^Auto · /, '').replace(/\s*\(selection\)$/, '');
  const base = (f) => f.name.split('/').pop();
  const autoSub = files.map(base).slice(0, 4).join('  ·  ') + (files.length > 4 ? `  +${files.length - 4}` : '');
  const sub = (get(settings, 'cards.introSubtitle') || '').trim();
  return {
    title: custom || name || (files[0] && base(files[0])) || 'Untitled',
    subtitle: sub || autoSub,
    langs: get(settings, 'cards.introChips') !== false ? langs.slice(0, 3) : [],
  };
}

export function outroInfo(settings) {
  return {
    title: (get(settings, 'cards.outroTitle') || '').trim() || 'made with Pawplay',
    subtitle: (get(settings, 'cards.outroSubtitle') || '').trim() || ((get(settings, 'cards.outroTitle') || '').trim() ? '' : 'Free on the VS Code Marketplace'),
    cta: (get(settings, 'cards.outroCta') || '').trim(),
    handle: (get(settings, 'cards.handle') || '').trim(),
    logo: get(settings, 'cards.outroLogo') !== false,
    custom: !!(get(settings, 'cards.outroTitle') || '').trim(),
  };
}

function backdrop(ctx, W, H, theme, style) {
  const st = style || { bg: theme.outer, dark: theme.dark, pattern: 'paws' };
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const pat = st.pattern || 'paws';
  if (pat === 'none') return;
  ctx.save();
  const ink = st.dark ? '#ffffff' : '#000000';
  const s = Math.min(W, H) / 1080;
  if (pat === 'paws') {
    ctx.globalAlpha = st.dark ? 0.06 : 0.07;
    const step = 150 * s;
    for (let y = -step / 2, row = 0; y < H + step; y += step, row++) {
      for (let x = (row % 2) * step / 2 - step / 2; x < W + step; x += step) drawPaw(ctx, x, y, 46 * s, ink);
    }
  } else if (pat === 'dots') {
    ctx.globalAlpha = st.dark ? 0.12 : 0.1; ctx.fillStyle = ink;
    const step = 46 * s;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) { ctx.beginPath(); ctx.arc(x, y, 3 * s, 0, 7); ctx.fill(); }
  } else if (pat === 'grid') {
    ctx.globalAlpha = st.dark ? 0.09 : 0.08; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, 1.5 * s);
    const step = 72 * s;
    for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  } else if (pat === 'glow') {
    const r = Math.max(W, H) * 0.6;
    const g2 = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, r);
    g2.addColorStop(0, (st.accent || '#21c7b4') + '55'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// how each piece comes in: k is that piece's 0..1 progress
function enter(anim, k, s) {
  const e = easeOut(k);
  if (anim === 'fade') return { a: e, dy: 0, sc: 1 };
  if (anim === 'pop') { const o = k < 1 ? 1 + Math.sin(Math.min(1, k) * Math.PI) * 0.12 * (1 - k) : 1; return { a: Math.min(1, k * 2.5), dy: 0, sc: (0.6 + 0.4 * e) * o }; }
  return { a: e, dy: (1 - e) * 30 * s, sc: 1 }; // rise (and typewriter for non-title parts)
}

function drawPaw(ctx, x, y, size, color) {
  const k = size / 24;
  ctx.save(); ctx.translate(x - 12 * k, y - 12 * k); ctx.scale(k, k); ctx.fillStyle = color;
  [[4.6, 11.1, 2.05, 2.55, -24], [8.75, 6.4, 2.2, 2.8, -9], [15.25, 6.4, 2.2, 2.8, 9], [19.4, 11.1, 2.05, 2.55, 24]].forEach(([cx, cy, rx, ry, rot]) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot * Math.PI / 180, 0, Math.PI * 2); ctx.fill(); });
  ctx.fill(new Path2D('M12 11.3c-1.85 0-3.2 1.35-4.3 3-.95 1.4-2.55 2.3-2.55 4.1 0 1.75 1.4 2.9 3.05 2.9 1.5 0 2.45-.75 3.8-.75s2.3.75 3.8.75c1.65 0 3.05-1.15 3.05-2.9 0-1.8-1.6-2.7-2.55-4.1-1.1-1.65-2.45-3-4.3-3z'));
  ctx.restore();
}

// the Pawplay logo: teal dog-eared tile with a paw pressing play
export function drawLogo(ctx, x, y, size) {
  const k = size / 100;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = '#21c7b4';
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(72, 0); ctx.lineTo(100, 28); ctx.lineTo(100, 84); ctx.arcTo(100, 100, 84, 100, 16); ctx.lineTo(16, 100); ctx.arcTo(0, 100, 0, 84, 16); ctx.lineTo(0, 16); ctx.arcTo(0, 0, 16, 0, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#159e8f';
  ctx.beginPath(); ctx.moveTo(72, 0); ctx.lineTo(72, 20); ctx.arcTo(72, 28, 80, 28, 8); ctx.lineTo(100, 28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4fffd';
  [[24, 46, 7, 9, -24], [38, 30, 7.5, 9.5, -9], [56, 30, 7.5, 9.5, 9], [70, 46, 7, 9, 24]].forEach(([cx, cy, rx, ry, rot]) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot * Math.PI / 180, 0, Math.PI * 2); ctx.fill(); });
  ctx.beginPath(); ctx.moveTo(36, 52); ctx.lineTo(36, 84); ctx.lineTo(66, 68); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = '#f4fffd'; ctx.stroke(); ctx.fill();
  ctx.restore();
}

function pill(ctx, x, y, text, color, s, look) {
  ctx.font = `700 ${Math.round(26 * s)}px ${UI}`;
  const w = ctx.measureText(text).width + 44 * s, h = 50 * s;
  // on the theme backdrop a faint glass pill; on bright card styles a darker one so text stays readable
  ctx.fillStyle = look === 'light' ? 'rgba(0,0,0,0.75)' : look === 'tint' ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.1)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x - w / 2 + 22 * s, y, 7 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.fillText(text, x - w / 2 + 36 * s, y + 1);
  return w;
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/), out = [];
  let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (ctx.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; }
  if (cur) out.push(cur);
  return out;
}

// p: 0..1 through the card's own time; alpha for crossfades
export function drawIntro(ctx, W, H, theme, info, p, alpha) {
  const s = Math.min(W, H) / 1080, tall = H > W;
  const st = info.style || null;
  const anim = (st && st.animation) || 'rise';
  ctx.save();
  ctx.globalAlpha = alpha;
  backdrop(ctx, W, H, theme, st);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const A = enter(anim, p * 2.2, s), B = enter(anim, p * 2.2 - 0.25, s), C = enter(anim, p * 2.2 - 0.45, s);
  const cy = H / 2;
  const textColor = st ? st.text : (theme.dark ? '#ffffff' : '#111111');
  // language pills
  if (info.langs.length) {
    ctx.globalAlpha = alpha * A.a;
    const gap = 14 * s;
    ctx.font = `700 ${Math.round(26 * s)}px ${UI}`;
    const widths = info.langs.map((l) => ctx.measureText(LANG_NAMES[l]).width + 44 * s);
    const total = widths.reduce((x, y) => x + y, 0) + gap * (widths.length - 1);
    let x = W / 2 - total / 2;
    info.langs.forEach((l, i) => { pill(ctx, x + widths[i] / 2, cy - (tall ? 210 : 150) * s + A.dy, LANG_NAMES[l], LANG_COLORS[l] || '#888', s, st ? (st.dark ? 'tint' : 'light') : null); x += widths[i] + gap; });
  }
  // title
  const size = Math.round((tall ? 96 : 88) * s);
  ctx.textAlign = 'center';
  ctx.font = `800 ${size}px ${UI}`;
  ctx.fillStyle = textColor;
  let title = info.title;
  if (anim === 'typewriter') {
    const n = Math.floor(Math.min(1, Math.max(0, p * 1.8 - 0.1)) * title.length);
    title = title.slice(0, n);
  }
  const lines = wrap(ctx, info.title, W * 0.84).slice(0, 3);
  const lh = size * 1.12;
  const top = cy - (lines.length - 1) * lh / 2 - 10 * s + B.dy;
  ctx.save();
  ctx.globalAlpha = alpha * (anim === 'typewriter' ? 1 : B.a);
  ctx.translate(W / 2, cy); ctx.scale(B.sc, B.sc); ctx.translate(-W / 2, -cy);
  let left = title.length;
  lines.forEach((ln, i) => {
    const shown = anim === 'typewriter' ? ln.slice(0, Math.max(0, left)) : ln;
    left -= ln.length + 1;
    if (anim === 'typewriter') {
      // left-aligned at the full line's start, so letters don't slide around
      const w = ctx.measureText(ln).width;
      ctx.textAlign = 'left';
      ctx.fillText(shown, W / 2 - w / 2, top + i * lh);
      if (left < 0 && left > -ln.length - 2 && Math.floor(p * 12) % 2 === 0) { const cw = ctx.measureText(shown).width; ctx.fillStyle = st ? st.accent : '#21c7b4'; ctx.fillRect(W / 2 - w / 2 + cw + 6 * s, top + i * lh - size * 0.45, 8 * s, size * 0.9); ctx.fillStyle = textColor; }
      ctx.textAlign = 'center';
    } else ctx.fillText(shown, W / 2, top + i * lh);
  });
  ctx.restore();
  // accent underline
  if (st) {
    ctx.globalAlpha = alpha * C.a;
    ctx.fillStyle = st.accent;
    const uw = 120 * s * easeOut(p * 2.2 - 0.4);
    ctx.beginPath(); ctx.roundRect(W / 2 - uw / 2, top + (lines.length - 1) * lh + size * 0.72, uw, 8 * s, 4 * s); ctx.fill();
  }
  // subtitle
  ctx.globalAlpha = alpha * C.a * 0.8;
  ctx.fillStyle = textColor;
  ctx.font = `500 ${Math.round(30 * s)}px ${UI}`;
  ctx.fillText(info.subtitle, W / 2, top + (lines.length - 1) * lh + (tall ? 130 : 110) * s + C.dy);
  ctx.restore();
}

// info: outroInfo() (or, from older callers, just a handle string)
export function drawOutro(ctx, W, H, theme, info, p, alpha) {
  if (typeof info === 'string' || !info) info = Object.assign(outroInfo({}), { handle: info || '' });
  const s = Math.min(W, H) / 1080, tall = H > W;
  const st = info.style || null;
  const anim = (st && st.animation) || 'rise';
  const textColor = st ? st.text : (theme.dark ? '#ffffff' : '#111111');
  const accent = st ? st.accent : '#21c7b4';
  ctx.save();
  ctx.globalAlpha = alpha;
  backdrop(ctx, W, H, theme, st);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const A = enter(anim === 'typewriter' ? 'pop' : anim, p * 2, s), B = enter(anim === 'typewriter' ? 'rise' : anim, p * 2 - 0.3, s), C = enter(anim === 'typewriter' ? 'rise' : anim, p * 2 - 0.5, s);
  const lines = [];
  // stack: logo, title, subtitle, cta, handle; centred as a group
  const logo = info.logo ? (tall ? 230 : 190) * s : 0;
  const titleSize = Math.round((tall ? 78 : 70) * s);
  ctx.font = `800 ${titleSize}px ${UI}`;
  const titleLines = wrap(ctx, info.title, W * 0.84).slice(0, 3);
  let h = (logo ? logo + 40 * s : 0) + titleLines.length * titleSize * 1.12;
  if (info.subtitle) h += 70 * s;
  if (info.cta) h += 100 * s;
  if (info.handle) h += 80 * s;
  let y = H / 2 - h / 2 - (tall ? 40 : 20) * s;
  if (logo) {
    ctx.save();
    ctx.globalAlpha = alpha * A.a;
    const cx = W / 2, cy = y + logo / 2;
    ctx.translate(cx, cy); ctx.scale(A.sc * (0.8 + 0.2 * easeOut(p * 2)), A.sc * (0.8 + 0.2 * easeOut(p * 2))); ctx.translate(-cx, -cy);
    drawLogo(ctx, W / 2 - logo / 2, y, logo);
    ctx.restore();
    y += logo + 40 * s;
  }
  ctx.globalAlpha = alpha * B.a;
  ctx.fillStyle = textColor;
  ctx.font = `800 ${titleSize}px ${UI}`;
  titleLines.forEach((ln) => { ctx.fillText(ln, W / 2, y + titleSize * 0.56 + B.dy); y += titleSize * 1.12; });
  if (info.subtitle) {
    ctx.globalAlpha = alpha * C.a * 0.8;
    ctx.font = `500 ${Math.round(32 * s)}px ${UI}`;
    ctx.fillText(info.subtitle, W / 2, y + 36 * s + C.dy);
    y += 70 * s;
  }
  if (info.cta) {
    ctx.globalAlpha = alpha * C.a;
    ctx.font = `800 ${Math.round(34 * s)}px ${UI}`;
    const w = ctx.measureText(info.cta).width + 70 * s, bh = 76 * s;
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y + 22 * s + C.dy, w, bh, bh / 2); ctx.fill();
    ctx.fillStyle = isLight(accent) ? '#141414' : '#ffffff';
    ctx.fillText(info.cta, W / 2, y + 22 * s + bh / 2 + C.dy);
    y += 100 * s;
  }
  if (info.handle) {
    ctx.globalAlpha = alpha * C.a;
    ctx.font = `700 ${Math.round(40 * s)}px ${UI}`;
    ctx.fillStyle = info.cta ? textColor : accent;
    ctx.fillText(info.handle, W / 2, y + 50 * s + C.dy);
  }
  // your own end card still credits Pawplay, quietly
  if (info.custom) {
    ctx.globalAlpha = alpha * C.a * 0.6;
    ctx.fillStyle = textColor;
    ctx.font = `600 ${Math.round(24 * s)}px ${UI}`;
    ctx.fillText('made with Pawplay', W / 2, H - (tall ? 150 : 70) * s);
  }
  void lines;
  ctx.restore();
}
