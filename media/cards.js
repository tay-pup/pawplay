// Intro and outro cards for exported videos.
import { langFor } from './highlight.js';

const UI = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const LANG_NAMES = { csharp: 'C#', js: 'JavaScript', python: 'Python', java: 'Java', c: 'C / C++', go: 'Go', rust: 'Rust', php: 'PHP', ruby: 'Ruby', lua: 'Lua', shell: 'Shell', sql: 'SQL', json: 'JSON', css: 'CSS', html: 'HTML', markdown: 'Markdown' };
const LANG_COLORS = { csharp: '#9b4f96', js: '#f1e05a', python: '#3572a5', java: '#b07219', c: '#5c6bc0', go: '#00add8', rust: '#dea584', php: '#4f5d95', ruby: '#cc342d', json: '#cbcb41', css: '#563d7c', html: '#e34c26', markdown: '#519aba', shell: '#89e051', sql: '#e38c00', lua: '#000080' };

const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export function introInfo(tape, settings) {
  const files = tape.files || [];
  const langs = [...new Set(files.map((f) => langFor(f.name, f.languageId)).filter((l) => LANG_NAMES[l]))];
  const custom = (settings['cards.introTitle'] || '').trim() || (settings['view.title'] || '').trim();
  const name = (tape.name || '').replace(/^Auto · /, '').replace(/\s*\(selection\)$/, '');
  return {
    title: custom || name || (files[0] && files[0].name) || 'Untitled',
    subtitle: files.map((f) => f.name).slice(0, 4).join('  ·  ') + (files.length > 4 ? `  +${files.length - 4}` : ''),
    langs: langs.slice(0, 3)
  };
}

function backdrop(ctx, W, H, theme) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, theme.outer[0]); g.addColorStop(1, theme.outer[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // soft paw-print pattern
  ctx.save();
  ctx.globalAlpha = theme.dark ? 0.06 : 0.07;
  const s = Math.min(W, H) / 1080, step = 150 * s;
  for (let y = -step / 2, row = 0; y < H + step; y += step, row++) {
    for (let x = (row % 2) * step / 2 - step / 2; x < W + step; x += step) drawPaw(ctx, x, y, 46 * s, theme.dark ? '#ffffff' : '#000000');
  }
  ctx.restore();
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

function pill(ctx, x, y, text, color, s) {
  ctx.font = `700 ${Math.round(26 * s)}px ${UI}`;
  const w = ctx.measureText(text).width + 44 * s, h = 50 * s;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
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
  ctx.save();
  ctx.globalAlpha = alpha;
  backdrop(ctx, W, H, theme);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const a = easeOut(p * 2.2), b = easeOut(p * 2.2 - 0.25), c = easeOut(p * 2.2 - 0.45);
  const cy = H / 2;
  // language pills
  if (info.langs.length) {
    ctx.globalAlpha = alpha * a;
    let total = 0; const gap = 14 * s;
    ctx.font = `700 ${Math.round(26 * s)}px ${UI}`;
    const widths = info.langs.map((l) => ctx.measureText(LANG_NAMES[l]).width + 44 * s);
    total = widths.reduce((x, y) => x + y, 0) + gap * (widths.length - 1);
    let x = W / 2 - total / 2;
    info.langs.forEach((l, i) => { pill(ctx, x + widths[i] / 2, cy - (tall ? 210 : 150) * s + (1 - a) * 20 * s, LANG_NAMES[l], LANG_COLORS[l] || '#888', s); x += widths[i] + gap; });
  }
  // title
  ctx.globalAlpha = alpha * b;
  const size = Math.round((tall ? 96 : 88) * s);
  ctx.font = `800 ${size}px ${UI}`;
  ctx.fillStyle = theme.dark ? '#ffffff' : '#111111';
  ctx.textAlign = 'center';
  const lines = wrap(ctx, info.title, W * 0.84).slice(0, 3);
  const lh = size * 1.12;
  const top = cy - (lines.length - 1) * lh / 2 - 10 * s + (1 - b) * 30 * s;
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, top + i * lh));
  // subtitle
  ctx.globalAlpha = alpha * c * 0.75;
  ctx.font = `500 ${Math.round(30 * s)}px ${UI}`;
  ctx.fillText(info.subtitle, W / 2, top + (lines.length - 1) * lh + (tall ? 120 : 100) * s + (1 - c) * 20 * s);
  ctx.restore();
}

export function drawOutro(ctx, W, H, theme, handle, p, alpha) {
  const s = Math.min(W, H) / 1080, tall = H > W;
  ctx.save();
  ctx.globalAlpha = alpha;
  backdrop(ctx, W, H, theme);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  const a = easeOut(p * 2), b = easeOut(p * 2 - 0.3), c = easeOut(p * 2 - 0.5);
  const cy = H / 2 - (tall ? 60 : 40) * s;
  // logo pops in
  const logo = (tall ? 230 : 200) * s * (0.8 + 0.2 * a);
  ctx.globalAlpha = alpha * a;
  drawLogo(ctx, W / 2 - logo / 2, cy - logo - 30 * s, logo);
  ctx.globalAlpha = alpha * b;
  ctx.fillStyle = theme.dark ? '#ffffff' : '#111111';
  ctx.font = `800 ${Math.round((tall ? 78 : 70) * s)}px ${UI}`;
  ctx.fillText('made with Pawplay', W / 2, cy + 50 * s + (1 - b) * 24 * s);
  ctx.globalAlpha = alpha * c * 0.8;
  ctx.font = `500 ${Math.round(32 * s)}px ${UI}`;
  ctx.fillText('Free on the VS Code Marketplace', W / 2, cy + 125 * s + (1 - c) * 16 * s);
  if (handle) {
    ctx.globalAlpha = alpha * c;
    ctx.font = `700 ${Math.round(40 * s)}px ${UI}`;
    ctx.fillStyle = '#21c7b4';
    ctx.fillText(handle, W / 2, cy + (tall ? 260 : 220) * s);
  }
  ctx.restore();
}
