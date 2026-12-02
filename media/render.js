// Draws one frame of a Pawplay replay onto a canvas. Shared by the live player and exports,
// so what you preview is exactly what you export.
import { tokenizeLine, langFor } from './highlight.js';
import { analyzeMarkdown, drawMarkdownLine } from './markdown.js';

export const THEMES = {
  'dark-modern': {
    label: 'Dark Modern', dark: true,
    outer: ['#14161c', '#20242e'], bg: '#1f1f1f', title: '#181818', tabActive: '#1f1f1f', tabIdle: '#181818', border: '#2b2b2b',
    fg: '#cccccc', gutter: '#6e7681', gutterActive: '#cccccc', lineHi: 'rgba(255,255,255,0.04)', sel: 'rgba(38,79,120,0.85)', cursor: '#aeafad', accent: '#0078d4',
    tok: { kw: '#569cd6', ctrl: '#c586c0', str: '#ce9178', num: '#b5cea8', com: '#6a9955', type: '#4ec9b0', fn: '#dcdcaa', tag: '#569cd6', attr: '#9cdcfe', punct: '#cccccc', plain: '#9cdcfe', head: '#569cd6', bold: '#cccccc' }
  },
  'shades-of-purple': {
    label: 'Shades of Purple', dark: true,
    outer: ['#1e1e3f', '#2d2b55'], bg: '#2d2b55', title: '#1e1e3f', tabActive: '#2d2b55', tabIdle: '#222244', border: '#1e1e3f',
    fg: '#ffffff', gutter: '#a599e9', gutterActive: '#ffffff', lineHi: 'rgba(30,30,63,0.6)', sel: 'rgba(179,98,255,0.35)', cursor: '#fad000', accent: '#fad000',
    tok: { kw: '#ff9d00', ctrl: '#ff9d00', str: '#a5ff90', num: '#ff628c', com: '#b362ff', type: '#80ffbb', fn: '#fad000', tag: '#9effff', attr: '#fad000', punct: '#e1efff', plain: '#9effff', head: '#fad000', bold: '#ff9d00' }
  },
  'light-modern': {
    label: 'Light Modern', dark: false,
    outer: ['#dfe6ee', '#f4f7fa'], bg: '#ffffff', title: '#f8f8f8', tabActive: '#ffffff', tabIdle: '#f3f3f3', border: '#e5e5e5',
    fg: '#3b3b3b', gutter: '#6e7781', gutterActive: '#171184', lineHi: 'rgba(0,0,0,0.035)', sel: 'rgba(173,214,255,0.9)', cursor: '#000000', accent: '#005fb8',
    tok: { kw: '#0000ff', ctrl: '#af00db', str: '#a31515', num: '#098658', com: '#008000', type: '#267f99', fn: '#795e26', tag: '#800000', attr: '#e50000', punct: '#3b3b3b', plain: '#001080', head: '#0000ff', bold: '#3b3b3b' }
  },
  'pawplay-lagoon': {
    label: 'Pawplay Lagoon', dark: true,
    outer: ['#0a1d20', '#123338'], bg: '#102a2e', title: '#0c2225', tabActive: '#102a2e', tabIdle: '#0c2225', border: '#0a1d20',
    fg: '#e6fffb', gutter: '#4f8a85', gutterActive: '#9ff5e6', lineHi: 'rgba(33,199,180,0.07)', sel: 'rgba(33,199,180,0.3)', cursor: '#21c7b4', accent: '#21c7b4',
    tok: { kw: '#21c7b4', ctrl: '#ff8fc0', str: '#ffd27f', num: '#ff9e7a', com: '#5d8f8a', type: '#9ff5e6', fn: '#7fd4ff', tag: '#21c7b4', attr: '#9ff5e6', punct: '#bfe9e3', plain: '#e6fffb', head: '#21c7b4', bold: '#ffd27f' }
  },
  'pawmark-pink': {
    label: 'Pawmark Pink', dark: true,
    outer: ['#1a1220', '#2a1a2f'], bg: '#1e1b2e', title: '#17141f', tabActive: '#1e1b2e', tabIdle: '#17141f', border: '#130f1a',
    fg: '#fff7fb', gutter: '#7f6f95', gutterActive: '#ff5fa2', lineHi: 'rgba(255,95,162,0.06)', sel: 'rgba(255,95,162,0.28)', cursor: '#ff5fa2', accent: '#ff5fa2',
    tok: { kw: '#ff5fa2', ctrl: '#ff8fc0', str: '#b69cff', num: '#ffb86b', com: '#6f6585', type: '#7ee0ff', fn: '#ffd166', tag: '#ff5fa2', attr: '#b69cff', punct: '#d8cfe6', plain: '#fff7fb', head: '#ff5fa2', bold: '#ffd166' }
  }
};

// "Match VS Code": take background/foreground from the editor, tokens from the closest built-in theme
export function matchTheme(css) {
  const get = (n, d) => (css.getPropertyValue(n) || '').trim() || d;
  const bg = get('--vscode-editor-background', '#1f1f1f');
  const dark = luminance(bg) < 0.5;
  const base = dark ? THEMES['dark-modern'] : THEMES['light-modern'];
  return Object.assign({}, base, {
    label: 'Match VS Code',
    bg,
    tabActive: bg,
    fg: get('--vscode-editor-foreground', base.fg),
    title: get('--vscode-editorGroupHeader-tabsBackground', base.title),
    tabIdle: get('--vscode-tab-inactiveBackground', base.tabIdle),
    gutter: get('--vscode-editorLineNumber-foreground', base.gutter),
    gutterActive: get('--vscode-editorLineNumber-activeForeground', base.gutterActive),
    cursor: get('--vscode-editorCursor-foreground', base.cursor),
    sel: get('--vscode-editor-selectionBackground', base.sel),
    accent: get('--vscode-focusBorder', base.accent),
    outer: dark ? [shade(bg, -0.35), shade(bg, -0.1)] : [shade(bg, -0.08), shade(bg, -0.02)]
  });
}

function hexToRgb(h) {
  const m = /^#?([\da-f]{6}|[\da-f]{3})/i.exec(h || '');
  if (!m) return [30, 30, 30];
  const v = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
}
function luminance(h) { const [r, g, b] = hexToRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function shade(h, amt) { const c = hexToRgb(h).map((v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))); return `rgb(${c.join(',')})`; }

const FONT_STACK = '"Cascadia Code", "JetBrains Mono", Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", monospace';
const UI_STACK = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';

export class Renderer {
  constructor() {
    this.cache = new Map(); // file index -> {version, states}
    this.cams = new Map();  // file index -> {y, x}
    this.lastActive = -1;
  }

  resetCamera() { this.cams.clear(); this.lastActive = -1; this.zoom = null; this.lastFocus = null; }

  lineStates(model, f, lines, lang) {
    const c = this.cache.get(f);
    if (c && c.version === model.versions[f] && c.text === model.texts[f]) return c.states;
    const states = new Array(lines.length);
    let st = null;
    for (let i = 0; i < lines.length; i++) {
      states[i] = st;
      // only carry multi-line state; tokenizing everything is cheap enough per change
      if (st || lines[i].includes('/*') || lines[i].includes('"""') || lines[i].includes("'''") || lines[i].includes('<!--') || lines[i].includes('```')) {
        st = tokenizeLine(lines[i], lang, st).state;
      }
    }
    this.cache.set(f, { version: model.versions[f], text: model.texts[f], states });
    return states;
  }

  mdMeta(model, f, lines) {
    const key = 'md' + f;
    const c = this.cache.get(key);
    if (c && c.text === model.texts[f]) return c.meta;
    const meta = analyzeMarkdown(lines);
    this.cache.set(key, { text: model.texts[f], meta });
    return meta;
  }

  // dt: seconds since last frame (for smooth scrolling); clock: ms for cursor blinking
  // Zoom & focus: while code is being typed, the camera eases in toward the cursor,
  // and eases back out when typing pauses, the file changes or the terminal runs.
  draw(ctx, W, H, model, theme, opts, dt, clock) {
    if (opts.live && opts.live.showcase) return this.drawShowcase(ctx, W, H, model, theme, opts, dt, clock);
    const tallFrame = H > W;
    const zoomMax = ({ gentle: 1.28, strong: 1.55 }[opts.zoom] || 0) * (tallFrame ? 0.9 : 1);
    if (!zoomMax || !this.lastLayout) { this.zoom = null; return this.drawScene(ctx, W, H, model, theme, opts, dt, clock); }
    const L = this.lastLayout;
    // the zoom happens inside the content area, so the title and badge bands stay put
    const top = Math.max(0, (L.frame === 'window' ? L.y0 : L.y0) - 12 * L.s);
    const contentBottom = (L.liveRect && L.tall ? L.liveRect.y + L.liveRect.h : L.y0 + L.wh) + 12 * L.s;
    // with a live view showing, only the code window zooms; the browser or terminal stays as it is
    const inWindow = !!L.liveRect;
    const R = inWindow
      ? { x: L.cx0, y: L.codeTop, w: L.cww, h: L.y0 + L.wh - L.codeTop }
      : { x: 0, y: opts.caption || L.frame === 'window' ? top : 0, w: W, h: Math.min(H, contentBottom) - (opts.caption || L.frame === 'window' ? top : 0) };
    const z = this.zoom || (this.zoom = { z: 1, x: R.x + R.w / 2, y: R.y + R.h / 2 });
    const f = model.active;
    const typing = model.now - model.lastEdit[f] < 1100 && !(opts.live && opts.live.kind === 'terminal' && model.now > model.duration);
    const ease = (rate) => (dt > 0 ? 1 - Math.exp(-dt * rate) : 0);
    z.z += ((typing && this.lastFocus ? zoomMax : 1) - z.z) * ease(2.4);
    const hw = R.w / (2 * z.z), hh = R.h / (2 * z.z);
    if (this.lastFocus) {
      // horizontally: show line starts, slide right only when the cursor needs it
      const F = this.lastFocus, pad = 30 * L.s;
      let left = F.codeLeft - pad;
      if (F.cursorX + pad * 2 > left + hw * 2) left = F.cursorX + pad * 2 - hw * 2;
      // never pan past the code window's right edge
      const right = L.cx0 + L.cww + pad;
      if (left + hw * 2 > right) left = right - hw * 2;
      if (left < F.codeLeft - pad) left = (hw * 2 > right - (F.codeLeft - pad)) ? (F.codeLeft - pad + right) / 2 - hw : F.codeLeft - pad;
      const tx = left + hw;
      z.x += (tx - z.x) * ease(3.2);
      const ty = Math.min(L.y0 + L.wh, Math.max(L.y0, F.y));
      z.y += (ty - z.y) * ease(3.2);
    }
    if (z.z < 1.002) return this.drawScene(ctx, W, H, model, theme, opts, dt, clock);
    const cx = Math.min(R.x + R.w - hw, Math.max(R.x + hw, z.x));
    const cy = Math.min(R.y + R.h - hh, Math.max(R.y + hh, z.y));
    if (inWindow) {
      this.drawScene(ctx, W, H, model, theme, opts, dt, clock);
      ctx.save();
      ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
      ctx.fillStyle = theme.bg; ctx.fillRect(R.x, R.y, R.w, R.h);
      ctx.translate(R.x + R.w / 2, R.y + R.h / 2);
      ctx.scale(z.z, z.z);
      ctx.translate(-cx, -cy);
      this.drawScene(ctx, W, H, model, theme, Object.assign({}, opts, { noOverlay: true }), 0, clock);
      ctx.restore();
      return;
    }
    // backdrop for the bands outside the zoomed area
    if (L.frame === 'window') { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, theme.outer[0]); g.addColorStop(1, theme.outer[1]); ctx.fillStyle = g; }
    else ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
    ctx.translate(R.x + R.w / 2, R.y + R.h / 2);
    ctx.scale(z.z, z.z);
    ctx.translate(-cx, -cy);
    this.drawScene(ctx, W, H, model, theme, Object.assign({}, opts, { noOverlay: true }), dt, clock);
    ctx.restore();
    this.paintCaption(ctx, W, H, theme, opts, this.lastLayout);
    this.paintWatermark(ctx, W, H, theme, this.lastLayout);
  }

  // Showcase ending: the code fades away and the browser grows to fill the video
  drawShowcase(ctx, W, H, model, theme, opts, dt, clock) {
    const sc = opts.live.showcase;
    const tall = H > W;
    const s = Math.min(W / (tall ? 1080 : 1920), H / (tall ? 1920 : 1080));
    const frame = opts.frame || 'window';
    if (frame === 'window') { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, theme.outer[0]); g.addColorStop(1, theme.outer[1]); ctx.fillStyle = g; }
    else ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    const e = sc.p < 0.5 ? 4 * sc.p * sc.p * sc.p : 1 - Math.pow(-2 * sc.p + 2, 3) / 2;
    // where the browser starts: its place next to the code
    let from = null;
    if (sc.p < 1) {
      const stub = Object.assign({}, opts.live, { showcase: null, draw: (c, r) => { from = r; } });
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - e * 1.6);
      this.drawScene(ctx, W, H, model, theme, Object.assign({}, opts, { live: stub, noOverlay: true }), sc.p > 0 ? 0 : dt, clock);
      ctx.restore();
      if (from) this.showFrom = from;
    }
    from = from || this.showFrom;
    const m = frame === 'window' ? Math.round((tall ? 40 : 46) * s) : 0;
    const wm = Math.round((frame === 'window' ? (tall ? 58 : 0) : (tall ? 120 : 44)) * s); // room for the badge
    const F = { x: m, y: m, w: W - 2 * m, h: H - 2 * m - wm };
    if (!from) from = { x: F.x + F.w * 0.25, y: F.y + F.h * 0.25, w: F.w * 0.5, h: F.h * 0.5 };
    const R = { x: from.x + (F.x - from.x) * e, y: from.y + (F.y - from.y) * e, w: from.w + (F.w - from.w) * e, h: from.h + (F.h - from.h) * e };
    opts.live.draw(ctx, R, { s, theme, frame, clock }, F);
    this.lastLayout = null;
    this.paintWatermark(ctx, W, H, theme, { x0: F.x, y0: F.y, ww: F.w, wh: F.h + wm * 0.15, tall, s, frame, liveRect: null });
  }

  // VS Code-style explorer: the files written so far, as a tree; new files flash in
  drawExplorer(ctx, model, theme, opts, r) {
    const { s } = r;
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = theme.title; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = theme.border; ctx.fillRect(r.x + r.w - Math.max(1, s), r.y, Math.max(1, s), r.h);
    const pad = 16 * s, rowH = Math.round(30 * s);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `600 ${Math.round(12.5 * s)}px ${UI_STACK}`;
    ctx.fillStyle = withAlpha(theme.fg, 0.55);
    ctx.fillText('EXPLORER', r.x + pad, r.y + 22 * s);
    ctx.font = `700 ${Math.round(14 * s)}px ${UI_STACK}`;
    ctx.fillStyle = withAlpha(theme.fg, 0.85);
    ctx.fillText(fitText(ctx, '⌄ ' + (opts.project || 'PROJECT').toUpperCase(), r.w - pad * 2), r.x + pad * 0.6, r.y + 52 * s);
    // the tree of files that exist so far
    const rows = [];
    const shown = model.files.map((fl, i) => [fl.name, i]).filter(([, i]) => model.seen[i]);
    const tree = { dirs: new Map(), files: [] };
    for (const [name, i] of shown) {
      const parts = name.split('/');
      let node = tree;
      for (const d of parts.slice(0, -1)) { if (!node.dirs.has(d)) node.dirs.set(d, { dirs: new Map(), files: [] }); node = node.dirs.get(d); }
      node.files.push([parts[parts.length - 1], i]);
    }
    const walk = (node, depth) => {
      for (const d of [...node.dirs.keys()].sort((a, b) => a.localeCompare(b))) { rows.push({ dir: d, depth }); walk(node.dirs.get(d), depth + 1); }
      for (const [nm, i] of node.files.sort((a, b) => a[0].localeCompare(b[0]))) rows.push({ name: nm, i, depth });
    };
    walk(tree, 0);
    const top = r.y + 72 * s;
    const fit = Math.max(1, Math.floor((r.h - (top - r.y) - 8 * s) / rowH));
    const activeRow = rows.findIndex((row) => row.i === model.active);
    const first = Math.max(0, Math.min(rows.length - fit, activeRow - Math.floor(fit * 0.6)));
    ctx.font = `${Math.round(15 * s)}px ${UI_STACK}`;
    for (let k = 0; k < fit && first + k < rows.length; k++) {
      const row = rows[first + k];
      const y = top + k * rowH;
      const indent = r.x + pad * 0.6 + row.depth * 16 * s;
      if (row.dir) {
        ctx.fillStyle = withAlpha(theme.fg, 0.75);
        ctx.fillText(fitText(ctx, '⌄ ' + row.dir, r.x + r.w - indent - pad * 0.5), indent, y + rowH / 2);
        continue;
      }
      // when a file first appears, it flashes with the accent colour
      const born = model.firstSeen && isFinite(model.firstSeen[row.i]) ? model.firstSeen[row.i] : -1e9;
      const age = model.now - born;
      const active = row.i === model.active;
      if (active) { ctx.fillStyle = withAlpha(theme.accent, 0.16); ctx.fillRect(r.x, y, r.w - Math.max(1, s), rowH); ctx.fillStyle = theme.accent; ctx.fillRect(r.x, y, Math.max(2, 3 * s), rowH); }
      if (age < 1400) { ctx.fillStyle = withAlpha(theme.accent, 0.32 * (1 - age / 1400)); ctx.fillRect(r.x, y, r.w - Math.max(1, s), rowH); }
      const fx = indent + 16 * s;
      ctx.fillStyle = langColor(langFor(row.name, model.files[row.i].languageId));
      ctx.beginPath(); ctx.arc(fx, y + rowH / 2, 4.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = active ? theme.fg : withAlpha(theme.fg, 0.72);
      ctx.fillText(fitText(ctx, row.name, r.x + r.w - fx - 14 * s - pad * 0.5), fx + 12 * s, y + rowH / 2);
    }
    ctx.restore();
  }

  paintCaption(ctx, W, H, theme, opts, L) {
    if (!opts.caption) return;
    const { y0, tall, s } = L;
    const size = Math.round((tall ? 58 : 44) * s);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${size}px ${UI_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.dark ? '#ffffff' : '#111111';
    const lines = wrapText(ctx, opts.caption, W * 0.86).slice(0, 2);
    const lh = size * 1.18;
    const top = y0 / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, top + i * lh));
    ctx.restore();
  }

  paintWatermark(ctx, W, H, theme, L) {
    const { x0, y0, wh, liveRect, tall, s, frame } = L;
    ctx.save();
    ctx.textBaseline = 'middle';
    if (tall) {
      ctx.font = `600 ${Math.round(30 * s)}px ${UI_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
      const winBottom = liveRect ? liveRect.y + liveRect.h : y0 + wh;
      const bottom = frame === 'window' ? (H - winBottom) / 2 + winBottom : H - 75 * s;
      ctx.fillText('made with Pawplay ▶', W / 2, bottom);
    } else {
      ctx.font = `600 ${Math.round(19 * s)}px ${UI_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.5)';
      ctx.fillText('made with Pawplay ▶', W - (frame === 'window' ? x0 + 6 * s : 22 * s), H - (frame === 'window' ? y0 / 2 : 20 * s));
    }
    ctx.restore();
  }

  drawScene(ctx, W, H, model, theme, opts, dt, clock) {
    const s = Math.min(W, H) / 1080;
    const tall = H > W;
    const frame = opts.frame || 'window';
    let fontPx = Math.max(8, (opts.fontSize || 30) * s);
    let lineH = Math.round(fontPx * 1.55);
    ctx.save();
    ctx.textBaseline = 'middle';

    // background
    let x0 = 0, y0 = 0, ww = W, wh = H, radius = 0, liveRect = null;
    // live view: code on the left (or top in 9:16), what it does on the right (or bottom)
    function splitForLive(gap) {
      if (!opts.live) return null;
      if (!tall) {
        const cw = Math.round((ww - gap) * (opts.liveSplit || 0.55));
        const r = { x: x0 + cw + gap, y: y0, w: ww - cw - gap, h: wh };
        ww = cw;
        return r;
      }
      const ch = Math.round((wh - gap) * (opts.liveSplit || 0.55));
      const r = { x: x0, y: y0 + ch + gap, w: ww, h: wh - ch - gap };
      wh = ch;
      return r;
    }
    const drawCaption = () => { if (!opts.noOverlay) this.paintCaption(ctx, W, H, theme, opts, { y0, tall, s }); };

    if (frame === 'window') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, theme.outer[0]); g.addColorStop(1, theme.outer[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const mx = Math.round(W * (tall ? 0.035 : 0.055)), my = Math.round(H * (tall ? 0.13 : opts.caption ? 0.11 : 0.075));
      x0 = mx; y0 = my; ww = W - mx * 2; wh = H - my * 2; radius = Math.round(18 * s);
      liveRect = splitForLive(Math.round(28 * s));
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 60 * s; ctx.shadowOffsetY = 18 * s;
      roundRect(ctx, x0, y0, ww, wh, radius); ctx.fillStyle = theme.bg; ctx.fill();
      ctx.restore();
      drawCaption();
      ctx.save(); roundRect(ctx, x0, y0, ww, wh, radius); ctx.clip();
    } else {
      ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
      if (opts.caption) { y0 = Math.round((tall ? 200 : 96) * s); wh = H - y0 - (tall ? Math.round(150 * s) : 0); }
      liveRect = splitForLive(0);
      drawCaption();
    }
    // title / tab bar
    const barH = Math.round((frame === 'window' ? 64 : 56) * s);
    ctx.fillStyle = theme.title; ctx.fillRect(x0, y0, ww, barH);
    let tx = x0 + Math.round(18 * s);
    if (frame === 'window') {
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
        ctx.beginPath(); ctx.arc(x0 + Math.round((26 + i * 24) * s), y0 + barH / 2, 7.5 * s, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
      });
      tx = x0 + Math.round(108 * s);
    }
    if (opts.tabs !== false) {
      ctx.font = `${Math.round(17 * s)}px ${UI_STACK}`;
      let open = model.openFiles();
      const baseName = (fi) => model.files[fi].name.split('/').pop();
      const tabW = (fi) => Math.round(ctx.measureText(baseName(fi)).width + 64 * s) + Math.round(2 * s);
      // with lots of files open, drop the oldest tabs so the active one is always on screen
      const room = x0 + ww - 80 * s - tx;
      while (open.length > 1) {
        let used = 0;
        for (const fi of open) { used += tabW(fi); if (fi === model.active) break; }
        if (used <= room) break;
        open = open.slice(1);
      }
      for (const fi of open) {
        const name = baseName(fi);
        const tw = Math.round(ctx.measureText(name).width + 64 * s);
        const active = fi === model.active;
        ctx.fillStyle = active ? theme.tabActive : theme.tabIdle;
        ctx.fillRect(tx, y0 + (frame === 'window' ? 10 * s : 0), tw, barH - (frame === 'window' ? 10 * s : 0));
        if (active) { ctx.fillStyle = theme.accent; ctx.fillRect(tx, y0 + (frame === 'window' ? 10 * s : 0), tw, Math.max(1, 2.5 * s)); }
        ctx.fillStyle = langColor(langFor(name, model.files[fi].languageId));
        ctx.beginPath(); ctx.arc(tx + 22 * s, y0 + barH / 2 + (frame === 'window' ? 5 * s : 0), 5 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = active ? theme.fg : withAlpha(theme.fg, 0.55);
        ctx.fillText(name, tx + 36 * s, y0 + barH / 2 + (frame === 'window' ? 5 * s : 0));
        tx += tw + Math.round(2 * s);
        if (tx > x0 + ww - 80 * s) break;
      }
    }
    ctx.fillStyle = theme.border; ctx.fillRect(x0, y0 + barH, ww, Math.max(1, s));

    // file explorer down the left side (folders, or lots of files)
    const explorerMode = opts.explorer || 'auto';
    const showExplorer = explorerMode === 'on' || (explorerMode === 'auto' && !tall && (model.files.length >= 4 || model.files.some((fl) => fl.name.includes('/'))));
    let cx0 = x0, cww = ww;
    if (showExplorer) {
      const ew = Math.round(Math.min(ww * (tall ? 0.34 : 0.24), 330 * s));
      this.drawExplorer(ctx, model, theme, opts, { x: x0, y: y0 + barH + Math.max(1, s), w: ew, h: wh - barH - Math.max(1, s), s });
      cx0 = x0 + ew; cww = ww - ew;
    }

    // code area
    const f = model.active;
    const raw = model.texts[f] || '';
    const lines = raw.split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l).replace(/\t/g, '    '));
    const lang = langFor(model.files[f].name, model.files[f].languageId);
    const states = this.lineStates(model, f, lines, lang);
    const md = lang === 'markdown' && opts.formatMarkdown !== false ? this.mdMeta(model, f, lines) : null;
    ctx.font = `${fontPx}px ${FONT_STACK}`;
    let charW = ctx.measureText('M').width;
    // split view: shrink the code (down to 65%) so the longest line fits without sideways scrolling
    if (liveRect) {
      const finalText = (model.final && model.final[f]) || raw;
      const longest = finalText.split('\n').reduce((m, l) => Math.max(m, l.replace(/\t/g, '    ').length), 0) + 2;
      const finalLines = finalText.split('\n').length;
      const digitsW = Math.max(2, String(finalLines).length) * charW + (tall ? 36 : 56) * s;
      const avail = cww - digitsW - 24 * s;
      if (longest * charW > avail) {
        const k = Math.max(0.65, avail / (longest * charW));
        fontPx *= k; lineH = Math.round(fontPx * 1.55);
        ctx.font = `${fontPx}px ${FONT_STACK}`;
        charW = ctx.measureText('M').width;
      }
    }

    const cy0 = y0 + barH + Math.round(18 * s);
    const ch = y0 + wh - cy0 - Math.round(18 * s);
    const visible = Math.max(3, Math.floor(ch / lineH));
    const digits = Math.max(2, String(lines.length).length);
    const gutterW = opts.lineNumbers === false ? Math.round(24 * s) : Math.round(digits * charW + (tall ? 36 : 56) * s);
    const codeX = cx0 + gutterW;
    const codeW = cww - gutterW - Math.round(24 * s);
    const visibleCols = Math.max(10, Math.floor(codeW / charW));

    // cursor position (line/col) from the offset
    const off = Math.min(model.sel[1], raw.length);
    const before = raw.slice(0, off);
    const curLine = (before.match(/\n/g) || []).length;
    const lineStart = before.lastIndexOf('\n') + 1;
    const curCol = raw.slice(lineStart, off).replace(/\r/g, '').replace(/\t/g, '    ').length;

    // camera: keep the cursor comfortably in view, smoothly
    let cam = this.cams.get(f);
    if (!cam) { cam = { y: 0, x: 0, fresh: true }; this.cams.set(f, cam); }
    const snap = cam.fresh;
    cam.fresh = false;
    const lo = cam.y + visible * 0.25, hi = cam.y + visible * 0.7;
    let ty = cam.y;
    if (curLine < lo) ty = curLine - visible * 0.25;
    else if (curLine > hi) ty = curLine - visible * 0.7;
    ty = Math.max(0, Math.min(ty, Math.max(0, lines.length - visible + 2)));
    // stay at the left edge whenever the cursor fits; only scroll sideways for long lines
    let tx2 = 0;
    if (curCol > visibleCols - 4) tx2 = curCol - visibleCols + Math.min(12, Math.floor(visibleCols * 0.2));
    const k = snap || dt <= 0 ? 1 : 1 - Math.exp(-dt * 9);
    cam.y += (ty - cam.y) * k; cam.x += (tx2 - cam.x) * k;
    if (Math.abs(cam.y - ty) < 0.002) cam.y = ty;
    this.lastActive = f;

    ctx.save();
    ctx.beginPath(); ctx.rect(cx0, cy0 - 4 * s, cww, ch + 8 * s); ctx.clip();
    const first = Math.floor(cam.y);
    const yOff = (cam.y - first) * lineH;
    const xShift = cam.x * charW;

    // selection
    const [sa, sb] = [Math.min(model.sel[0], model.sel[1]), Math.max(model.sel[0], model.sel[1])];
    const selRanges = sa !== sb ? lineRanges(raw, sa, sb) : null;

    for (let r = 0; r <= visible + 1; r++) {
      const li = first + r;
      if (li >= lines.length) break;
      const y = cy0 + r * lineH - yOff;
      const mid = y + lineH / 2;
      if (li === curLine) { ctx.fillStyle = theme.lineHi; ctx.fillRect(cx0, y, cww, lineH); }
      if (selRanges && selRanges[li]) {
        const [c1, c2] = selRanges[li];
        ctx.fillStyle = theme.sel;
        ctx.fillRect(codeX + c1 * charW - xShift, y, Math.max(charW * 0.5, (c2 - c1) * charW), lineH);
      }
      if (opts.lineNumbers !== false) {
        ctx.fillStyle = li === curLine ? theme.gutterActive : theme.gutter;
        ctx.textAlign = 'right';
        ctx.fillText(String(li + 1), codeX - (tall ? 18 : 28) * s, mid);
        ctx.textAlign = 'left';
      }
      // tokens
      ctx.save();
      ctx.beginPath(); ctx.rect(codeX - 12, y, codeW + 14, lineH); ctx.clip();
      if (md && li !== curLine) {
        drawMarkdownLine(ctx, lines[li], md[li], { theme, codeX, codeW, y, lineH, mid, charW, fontPx, mono: FONT_STACK, xShift });
        ctx.restore();
        continue;
      }
      let col = 0;
      const { tokens } = tokenizeLine(lines[li], lang, states[li]);
      for (const [text, cls] of tokens) {
        const x = codeX + col * charW - xShift;
        if (x > codeX + codeW) break;
        if (x + text.length * charW >= codeX - charW) {
          ctx.fillStyle = theme.tok[cls] || theme.fg;
          if (cls === 'head' || cls === 'bold') { ctx.font = `bold ${fontPx}px ${FONT_STACK}`; }
          if (cls === 'com') ctx.font = `italic ${fontPx}px ${FONT_STACK}`;
          // draw char by char so the grid stays exact even if the font isn't truly monospace
          if (text.length < 120) { for (let q = 0; q < text.length; q++) if (text[q] !== ' ') ctx.fillText(text[q], x + q * charW, mid); }
          else ctx.fillText(text, x, mid);
          if (cls === 'head' || cls === 'bold' || cls === 'com') ctx.font = `${fontPx}px ${FONT_STACK}`;
        }
        col += text.length;
      }
      ctx.restore();
    }

    // where the cursor is on screen (the zoom camera follows it)
    {
      const cyScreen = cy0 + (curLine - first) * lineH - yOff + lineH / 2;
      const cxScreen = codeX + curCol * charW - xShift;
      this.lastFocus = { cursorX: cxScreen, codeLeft: cx0, y: Math.max(cy0, Math.min(cy0 + ch, cyScreen)) };
    }
    // cursor
    const sinceEdit = model.now - model.lastEdit[f];
    const blinkOn = opts.blink === false || sinceEdit < 600 || Math.floor(clock / 530) % 2 === 0;
    if (blinkOn && curLine >= first - 1 && curLine <= first + visible + 1) {
      const y = cy0 + (curLine - first) * lineH - yOff;
      ctx.fillStyle = theme.cursor;
      ctx.fillRect(codeX + curCol * charW - xShift - 1, y + lineH * 0.12, Math.max(2, 2.6 * s), lineH * 0.76);
    }
    ctx.restore();

    if (frame === 'window') ctx.restore();

    if (liveRect) {
      if (frame !== 'window') { ctx.fillStyle = theme.border; if (tall) ctx.fillRect(liveRect.x, liveRect.y - Math.max(1, s), liveRect.w, Math.max(2, 2 * s)); else ctx.fillRect(liveRect.x - Math.max(1, s), liveRect.y, Math.max(2, 2 * s), liveRect.h); }
      opts.live.draw(ctx, liveRect, { s, theme, frame, clock });
    }

    this.lastLayout = { x0, y0, ww, wh, liveRect, tall, s, frame, codeTop: y0 + barH, cx0, cww };
    if (!opts.noOverlay) this.paintWatermark(ctx, W, H, theme, this.lastLayout);
    ctx.restore();
  }
}

function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const out = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (ctx.measureText(next).width > maxW && cur) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

function lineRanges(raw, a, b) {
  const out = {};
  let line = 0, col = 0;
  for (let i = 0; i < Math.min(raw.length, b); i++) {
    const c = raw[i];
    if (i >= a) {
      if (!out[line]) out[line] = [col, col];
      out[line][1] = col + 1;
    }
    if (c === '\n') { line++; col = 0; } else if (c === '\t') col += 4; else if (c !== '\r') col++;
  }
  return out;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function withAlpha(color, a) {
  if (color.startsWith('#')) { const [r, g, b] = hexToRgb(color); return `rgba(${r},${g},${b},${a})`; }
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (m) { const p = m[1].split(',').slice(0, 3).join(','); return `rgba(${p},${a})`; }
  return color;
}

function langColor(lang) {
  return ({ csharp: '#9b4f96', js: '#f1e05a', python: '#3572a5', java: '#b07219', c: '#555599', go: '#00add8', rust: '#dea584', php: '#4f5d95', ruby: '#cc342d', json: '#cbcb41', css: '#563d7c', html: '#e34c26', markdown: '#519aba', shell: '#89e051', sql: '#e38c00', lua: '#000080' })[lang] || '#8a8a8a';
}
