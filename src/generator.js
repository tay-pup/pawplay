'use strict';
// Pawplay auto-replay generator.
// Turns finished code into a believable "someone typed this" timeline.
// Pure module (no vscode import) so it can be unit tested.
//
// Output: array of events { t, c?: [[offset, deleteLength, text]], s?: [anchor, active] }
// Applying every event's change, in order, to an empty string yields exactly `target`.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NEIGHBOURS = {
  q: 'wa', w: 'qes', e: 'wrd', r: 'etf', t: 'ryg', y: 'tuh', u: 'yij', i: 'uok', o: 'ipl', p: 'ol',
  a: 'qsz', s: 'adwx', d: 'sfec', f: 'dgrv', g: 'fhtb', h: 'gjyn', j: 'hkum', k: 'jli', l: 'ko',
  z: 'asx', x: 'zsc', c: 'xdv', v: 'cfb', b: 'vgn', n: 'bhm', m: 'nj'
};

const IMPORT_RE = /^\s*(using\s+[\w.]+\s*;|import\s|from\s+\S+\s+import\s|#include\s|package\s|const\s+\w+\s*=\s*require\(|require\(|@import\s)/;
const COMMENT_RE = /^\s*(\/\/|#(?!include)|\*|\/\*|<!--|--\s)/;
const ENTRY_RE = /\b(main|Main|__main__|run|start|init|setup|App|Program)\b/;

const DEFAULTS = {
  seed: 1,
  wpm: 75,            // average typing speed at 1x
  typoRate: 0.04,     // chance per word of a quick typo + backspace
  mistakeRate: 0.12,  // chance per eligible line of a missed ";" that gets fixed a moment later
  autocomplete: 0.7,  // chance to "accept a suggestion" for a long, already-seen identifier
  nonLinear: 0.35,    // how much it hops around instead of going top to bottom
  thinkPauses: true
};

// ---------- structure parsing ----------

function lineDepths(lines) {
  // brace depth at the start of each line (ignores braces in strings and // comments, roughly)
  const depths = new Array(lines.length + 1);
  let depth = 0;
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    depths[i] = depth;
    const line = lines[i];
    let inStr = null;
    for (let k = 0; k < line.length; k++) {
      const ch = line[k];
      const nx = line[k + 1];
      if (inBlockComment) {
        if (ch === '*' && nx === '/') { inBlockComment = false; k++; }
        continue;
      }
      if (inStr) {
        if (ch === '\\') { k++; continue; }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '/' && nx === '/') break;
      if (ch === '/' && nx === '*') { inBlockComment = true; k++; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
    }
  }
  depths[lines.length] = depth;
  return depths;
}

function indentOf(line) {
  const m = /^[ \t]*/.exec(line);
  return m[0].replace(/\t/g, '    ').length;
}

const isBlank = (l) => l.trim() === '';

function parseRange(lines, a, b, ctx, level) {
  // returns array of nodes covering [a, b) exactly
  const nodes = [];
  let i = a;
  while (i < b) {
    const start = i;
    // leading blank lines are glued onto the next item
    while (i < b && isBlank(lines[i])) i++;
    if (i >= b) {
      if (nodes.length) extendNode(nodes[nodes.length - 1], b);
      else nodes.push({ type: 'leaf', a: start, b, kind: 'code' });
      break;
    }
    const item = ctx.brace ? braceItem(lines, i, b, ctx) : indentItem(lines, i, b);
    // trailing blank lines stay with the item
    let end = item.end;
    while (end < b && isBlank(lines[end])) end++;
    if (item.block && level < 6 && item.bodyEnd - item.bodyStart > 3) {
      const children = parseRange(lines, item.bodyStart, item.bodyEnd, ctx, level + 1);
      nodes.push({
        type: 'block',
        header: [start, item.bodyStart],
        children,
        footer: [item.bodyEnd, end]
      });
    } else {
      const kind = IMPORT_RE.test(lines[i]) && !item.block ? 'import' : 'code';
      if (kind === 'import' && item.end - i > 1) {
        // split an import group into one chunk per line so they can be added over time
        for (let k = start; k < end; k++) {
          const isLast = k === end - 1 || lines.slice(k + 1, end).every(isBlank);
          if (isLast) { nodes.push({ type: 'leaf', a: k, b: end, kind: IMPORT_RE.test(lines[k]) ? 'import' : 'code' }); break; }
          nodes.push({ type: 'leaf', a: k, b: k + 1, kind: IMPORT_RE.test(lines[k]) ? 'import' : 'code' });
        }
      } else {
        nodes.push({ type: 'leaf', a: start, b: end, kind });
      }
    }
    i = end;
  }
  return nodes;
}

function extendNode(node, b) {
  if (node.type === 'leaf') node.b = b;
  else node.footer[1] = b;
}

function braceItem(lines, i, b, ctx) {
  const d = ctx.depths;
  const base = d[i];
  // header may span lines until the brace opens (e.g. Allman style or long signatures)
  let h = i;
  while (h < b && d[h + 1] <= base && h - i < 3) {
    const next = lines[h + 1];
    if (h + 1 < b && next !== undefined && /^\s*\{\s*$/.test(next)) { h++; continue; }
    break;
  }
  if (h < b && d[h + 1] > base) {
    // block: find the line where depth returns to base
    let e = h + 1;
    while (e < b && d[e + 1] > base) e++;
    if (e >= b) return { end: b, block: false };
    // e is the closing line
    return { end: e + 1, block: true, bodyStart: h + 1, bodyEnd: e };
  }
  // simple statements: group into a paragraph until a blank line or a block opener
  let e = i + 1;
  while (e < b && !isBlank(lines[e]) && d[e + 1] <= base && d[e] === base &&
         !(IMPORT_RE.test(lines[i]) !== IMPORT_RE.test(lines[e]))) {
    // stop before a line that starts a block
    let k = e;
    if (k + 1 <= b && d[k + 1] > base) break;
    e++;
  }
  return { end: e, block: false };
}

function indentItem(lines, i, b) {
  const ind = indentOf(lines[i]);
  let e = i + 1;
  while (e < b && (isBlank(lines[e]) || indentOf(lines[e]) > ind)) e++;
  // pull trailing blanks back out
  let last = e;
  while (last > i + 1 && isBlank(lines[last - 1])) last--;
  if (last - i > 1 && /:\s*(#.*)?$/.test(lines[i].trimEnd())) {
    return { end: last, block: true, bodyStart: i + 1, bodyEnd: last };
  }
  if (last - i > 1) return { end: last, block: false };
  // simple lines: paragraph of same-indent, non-block lines
  let p = i + 1;
  while (p < b && !isBlank(lines[p]) && indentOf(lines[p]) === ind &&
         !/:\s*(#.*)?$/.test(lines[p].trimEnd()) &&
         !(p + 1 < b && indentOf(lines[p + 1]) > ind) &&
         IMPORT_RE.test(lines[p]) === IMPORT_RE.test(lines[i])) p++;
  return { end: p, block: false };
}

// ---------- writing plan ----------

function nodeText(lines, node) {
  if (node.type === 'leaf') return lines.slice(node.a, node.b).join('\n');
  return lines.slice(node.header[0], node.footer[1]).join('\n');
}

function plan(nodes, lines, rand, opts, out, isTop) {
  // out: list of [a, b] leaf ranges in writing order
  const imports = nodes.filter((n) => n.type === 'leaf' && n.kind === 'import');
  const others = nodes.filter((n) => !(n.type === 'leaf' && n.kind === 'import'));

  const deferredImports = imports.slice(1);
  if (imports.length) out.push({ range: [imports[0].a, imports[0].b] });

  // pick an entry point to write first
  let order = others.slice();
  if (opts.nonLinear > 0 && order.length > 2) {
    let entryIdx = order.findIndex((n) => n.type === 'block' && ENTRY_RE.test(lines[n.header[0]]));
    if (entryIdx < 0 && rand() < opts.nonLinear) {
      // largest block
      let best = -1, size = -1;
      order.forEach((n, k) => {
        if (n.type !== 'block') return;
        const s = n.footer[1] - n.header[0];
        if (s > size) { size = s; best = k; }
      });
      entryIdx = best;
    }
    if (entryIdx > 0 && rand() < 0.5 + opts.nonLinear) {
      const [entry] = order.splice(entryIdx, 1);
      // keep leading simple code (like field declarations) before the entry block sometimes
      order.unshift(entry);
    }
    // light shuffle: neighbours swap
    const swapP = isTop ? opts.nonLinear * 0.6 : opts.nonLinear * 0.35;
    for (let k = 1; k < order.length - 1; k++) {
      if (rand() < swapP) { const tmp = order[k]; order[k] = order[k + 1]; order[k + 1] = tmp; k++; }
    }
  }

  // write, slipping deferred imports in after other work
  const slots = order.length;
  const importAt = deferredImports.map(() => 1 + Math.floor(rand() * Math.max(1, slots)));
  for (let k = 0; k < order.length; k++) {
    writeNode(order[k], lines, rand, opts, out);
    importAt.forEach((at, j) => { if (at === k + 1 && deferredImports[j]) { out.push({ range: [deferredImports[j].a, deferredImports[j].b], hop: true }); deferredImports[j] = null; } });
  }
  deferredImports.forEach((imp) => { if (imp) out.push({ range: [imp.a, imp.b], hop: true }); });
}

function writeNode(node, lines, rand, opts, out) {
  if (node.type === 'leaf') { out.push({ range: [node.a, node.b] }); return; }
  out.push({ range: node.header, think: true });
  if (node.footer[1] > node.footer[0]) out.push({ range: node.footer, skeleton: true });
  plan(node.children, lines, rand, opts, out, false);
}

// ---------- typing simulation ----------

function pairMap(line) {
  // map openIndex -> closeIndex for (), [], {}, "" on a single line, outside strings
  const map = new Map();
  if (COMMENT_RE.test(line)) return map;
  const stack = [];
  let inStr = null, strStart = -1;
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (inStr) {
      if (ch === '\\') { k++; continue; }
      if (ch === inStr) { if (inStr === '"') map.set(strStart, k); inStr = null; }
      continue;
    }
    if (ch === '/' && line[k + 1] === '/') break;
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; strStart = k; continue; }
    if (ch === '(' || ch === '[' || ch === '{') stack.push(k);
    else if (ch === ')' || ch === ']' || ch === '}') {
      const o = stack.pop();
      if (o !== undefined && ({ '(': ')', '[': ']', '{': '}' })[line[o]] === ch) map.set(o, k);
    }
  }
  return map;
}

function generate(target, userOpts) {
  const opts = Object.assign({}, DEFAULTS, userOpts || {});
  const rand = mulberry32(opts.seed || 1);
  const text = target.replace(/\r\n/g, '\n');
  const events = [];
  if (!text.length) return events;

  const lines = text.split('\n');
  const braceCount = (text.match(/[{}]/g) || []).length;
  const ctx = { brace: braceCount >= 2, depths: null };
  if (ctx.brace) ctx.depths = lineDepths(lines);

  let tree;
  try { tree = parseRange(lines, 0, lines.length, ctx, 0); } catch (e) { tree = [{ type: 'leaf', a: 0, b: lines.length, kind: 'code' }]; }
  const steps = [];
  plan(tree, lines, rand, opts, steps, true);

  // chunk text for a line range; concatenating all ranges in file order == text
  const chunkText = (a, b) => lines.slice(a, b).join('\n') + (b < lines.length ? '\n' : '');

  // which ranges are already written (by start line), to compute insert offsets
  const written = []; // sorted list of [a, len]
  let buf = '';
  let cur = 0;
  let t = 0;
  const charMs = 60000 / (opts.wpm * 5);

  const jitter = (base, spread) => base * (1 - spread + rand() * spread * 2);
  const push = (dt, change) => {
    t += Math.max(1, Math.round(dt));
    const ev = { t };
    if (change) {
      const [o, d, x] = change;
      buf = buf.slice(0, o) + x + buf.slice(o + d);
      ev.c = [[o, d, x]];
    }
    ev.s = [cur, cur];
    events.push(ev);
  };
  const insert = (str, dt) => { const o = cur; cur += str.length; push(dt, [o, 0, str]); };
  const backspace = (dt) => { cur -= 1; push(dt, [cur, 1, '']); };
  const moveTo = (off, dt) => { cur = off; push(dt, null); };
  const pause = (min, max) => min + rand() * (max - min);
  const wordSeen = (w) => new RegExp('\\b' + w.replace(/[$]/g, '\\$') + '\\b').test(buf);

  function offsetFor(a) {
    let off = 0;
    for (const [sa, len] of written) if (sa < a) off += len;
    return off;
  }

  // type `s` at the cursor like a person, with auto-indent, auto-closing pairs,
  // autocomplete, quick typos and the occasional missed ";" that gets fixed later
  function typeText(s, isChunkEnd) {
    const segs = s.split('\n');
    const pending = []; // {offset, ch, linesLeft}
    for (let li = 0; li < segs.length; li++) {
      const line = segs[li];
      if (li > 0) {
        insert('\n', jitter(charMs * 1.4, 0.4));
        // pending fixes check after each finished line
        for (const p of pending) p.linesLeft--;
        const due = pending.filter((p) => p.linesLeft <= 0);
        for (const p of due) fixMissing(p, pending);
      }
      const indMatch = /^[ \t]*/.exec(line)[0];
      if (indMatch.length) insert(indMatch, jitter(70, 0.5)); // editor auto-indent
      const body = line.slice(indMatch.length);
      if (!body.length) continue;
      if (opts.thinkPauses && rand() < 0.06) t += pause(400, 1600);

      // missed semicolon candidate
      let skipLast = false;
      if (body.endsWith(';') && li < segs.length - 1 && !COMMENT_RE.test(body) && rand() < opts.mistakeRate) skipLast = true;

      typeLine(body, indMatch.length, skipLast);
      if (skipLast) pending.push({ offset: cur, ch: ';', linesLeft: 1 + Math.floor(rand() * 2), back: null });
    }
    // flush any fixes still pending before leaving this chunk
    for (const p of pending.slice()) fixMissing(p, pending);
  }

  function fixMissing(p, pending) {
    const here = cur;
    t += pause(350, 1100); // "wait, that's wrong"
    moveTo(p.offset, pause(150, 350));
    insert(p.ch, jitter(charMs, 0.3));
    moveTo(here + 1, pause(200, 500));
    // later pending offsets that sit after this fix shift by one
    for (const q of pending) if (q !== p && q.offset >= p.offset) q.offset += 1;
    pending.splice(pending.indexOf(p), 1);
  }

  function typeLine(body, _indent, skipLast) {
    const pairs = pairMap(body);
    const autoClosed = new Set();
    const end = skipLast ? body.length - 1 : body.length;
    let k = 0;
    while (k < end) {
      const ch = body[k];
      // overtype an auto-inserted closer
      if (autoClosed.has(k)) { moveTo(cur + 1, jitter(charMs * 0.8, 0.4)); autoClosed.delete(k); k++; continue; }
      // word token
      const wm = /^[A-Za-z_$][\w$]*/.exec(body.slice(k, end));
      if (wm) {
        const word = wm[0];
        const blockedByCloser = [...autoClosed].some((c) => c >= k && c < k + word.length);
        if (!blockedByCloser && word.length >= 6 && rand() < opts.autocomplete && wordSeen(word)) {
          const n = 2 + Math.floor(rand() * 2);
          for (let q = 0; q < n; q++) insert(word[q], jitter(charMs, 0.5));
          insert(word.slice(n), pause(180, 420)); // accepts the suggestion
        } else {
          let q = 0;
          const doTypo = !blockedByCloser && word.length >= 3 && rand() < opts.typoRate;
          const typoAt = doTypo ? 1 + Math.floor(rand() * (word.length - 1)) : -1;
          while (q < word.length) {
            if (q === typoAt) {
              const lower = word[q].toLowerCase();
              const nb = NEIGHBOURS[lower];
              let wrong = nb ? nb[Math.floor(rand() * nb.length)] : 'e';
              if (word[q] !== lower) wrong = wrong.toUpperCase();
              insert(wrong, jitter(charMs, 0.4));
              let extra = 0;
              while (extra < 2 && q + 1 + extra < word.length && rand() < 0.5) { insert(word[q + 1 + extra], jitter(charMs, 0.4)); extra++; }
              t += pause(150, 450);
              for (let z = 0; z <= extra; z++) backspace(jitter(75, 0.3));
            }
            insert(word[q], jitter(charMs, 0.5));
            q++;
          }
        }
        k += word.length;
        continue;
      }
      // auto-closing pair
      if (pairs.has(k) && pairs.get(k) < end) {
        const close = pairs.get(k);
        const closer = body[close];
        const o = cur;
        cur += 1;
        t += Math.round(jitter(charMs, 0.5));
        buf = buf.slice(0, o) + ch + closer + buf.slice(o);
        events.push({ t, c: [[o, 0, ch + closer]], s: [cur, cur] });
        autoClosed.add(close);
        k++;
        continue;
      }
      // anything else, one key at a time
      const dt = ch === ' ' ? jitter(charMs * 0.9, 0.5) : /[^\w\s]/.test(ch) ? jitter(charMs * 1.3, 0.5) : jitter(charMs, 0.5);
      insert(ch, dt);
      k++;
    }
    // a closer at the very end that was auto-inserted but sits beyond `end` (when skipping ';') is impossible
  }

  for (const step of steps) {
    const [a, b] = step.range;
    if (b <= a) continue;
    const s = chunkText(a, b);
    const p = offsetFor(a);

    if (events.length) t += step.think && opts.thinkPauses ? pause(500, 1800) : pause(150, 600);

    if (p === buf.length) {
      if (cur !== p) moveTo(p, pause(200, 700));
      if (s.endsWith('\n')) { typeText(s.slice(0, -1)); insert('\n', jitter(charMs * 1.4, 0.4)); }
      else typeText(s);
    } else if (p > 0 && buf[p - 1] === '\n' && s.endsWith('\n')) {
      // hop to the end of the previous line, press Enter, type
      if (cur !== p - 1) moveTo(p - 1, pause(250, 800));
      insert('\n', jitter(charMs * 1.4, 0.4));
      typeText(s.slice(0, -1));
    } else if (s.endsWith('\n')) {
      // inserting at the very top: open a line above
      if (cur !== p) moveTo(p, pause(250, 800));
      const o = cur;
      t += Math.round(jitter(charMs * 1.4, 0.4));
      buf = buf.slice(0, o) + '\n' + buf.slice(o);
      events.push({ t, c: [[o, 0, '\n']], s: [o, o] });
      typeText(s.slice(0, -1));
    } else {
      if (cur !== p) moveTo(p, pause(250, 800));
      typeText(s);
    }
    written.push([a, s.length]);
  }

  if (buf !== text) {
    const err = new Error('Pawplay generator produced different text than the target');
    err.got = buf; err.want = text;
    throw err;
  }
  return events;
}

function applyEvents(events, initial) {
  let buf = initial || '';
  for (const ev of events) {
    if (!ev.c) continue;
    const changes = ev.c.slice().sort((x, y) => y[0] - x[0]);
    for (const [o, d, x] of changes) buf = buf.slice(0, o) + x + buf.slice(o + d);
  }
  return buf;
}

// Type only part of a file: everything outside [start, end) is already there.
// Offsets are in the LF-normalised text. Returns { initial, events }.
function generateInsertion(fullText, start, end, userOpts) {
  const text = fullText.replace(/\r\n/g, '\n');
  const piece = text.slice(start, end);
  const initial = text.slice(0, start) + text.slice(end);
  const events = generate(piece, userOpts).map((ev) => {
    const out = { t: ev.t };
    if (ev.c) out.c = ev.c.map(([o, d, x]) => [o + start, d, x]);
    if (ev.s) out.s = [ev.s[0] + start, ev.s[1] + start];
    return out;
  });
  return { initial, events };
}

module.exports = { generate, generateInsertion, applyEvents, DEFAULTS, _internal: { parseRange, lineDepths, pairMap } };
