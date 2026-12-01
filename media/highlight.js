// Small, fast syntax highlighter for the Pawplay player and exports.
// Token classes: kw, ctrl, str, num, com, type, fn, tag, attr, punct, plain, head, bold

const w = (s) => new Set(s.split(/\s+/).filter(Boolean));

const CTRL = w('if else for foreach while do switch case default break continue return throw try catch finally goto yield await when elif except raise pass with match loop in of then end unless until select fallthrough defer go');

const LANGS = {
  csharp: { line: '//', block: ['/*', '*/'], kw: w('abstract as base bool byte char checked class const decimal delegate double enum event explicit extern false fixed float implicit int interface internal is lock long namespace new null object operator out override params private protected public readonly ref sbyte sealed short sizeof stackalloc static string struct this true typeof uint ulong unchecked unsafe ushort using virtual void volatile var async get set value record init dynamic nameof where global partial required') },
  js: { line: '//', block: ['/*', '*/'], tpl: true, kw: w('class const debugger delete export extends false function import instanceof let new null super this true typeof var void async static get set undefined from as interface type enum implements private public protected readonly declare namespace abstract keyof any number string boolean never unknown') },
  python: { line: '#', triple: true, kw: w('and as assert async class def del False from global import is lambda None nonlocal not or True self cls print len range int str float list dict set tuple bool') },
  java: { line: '//', block: ['/*', '*/'], kw: w('abstract assert boolean byte char class const double enum extends final float implements import instanceof int interface long native new null package private protected public short static strictfp super synchronized this throws transient true false void volatile var record') },
  c: { line: '//', block: ['/*', '*/'], pre: true, kw: w('auto bool char class const constexpr double enum explicit extern false float friend inline int long mutable namespace new nullptr operator private protected public register short signed sizeof static struct template this true typedef typename union unsigned using virtual void volatile std include define') },
  go: { line: '//', block: ['/*', '*/'], kw: w('chan const func import interface map package range struct type var nil true false string int int64 float64 bool error byte rune make new len append') },
  rust: { line: '//', block: ['/*', '*/'], kw: w('as async const crate dyn enum extern false fn impl let mod move mut pub ref self Self static struct super trait true type unsafe use where i32 i64 u8 u32 u64 usize f32 f64 bool str String Vec Option Some None Ok Err') },
  php: { line: '//', block: ['/*', '*/'], kw: w('abstract array class clone const echo extends final function global implements include instanceof interface namespace new null private protected public require static true false use var') },
  ruby: { line: '#', kw: w('alias and begin class def defined? end ensure false module next nil not or redo rescue retry self super true undef require attr_accessor puts') },
  lua: { line: '--', kw: w('and function local nil not or true false') },
  shell: { line: '#', kw: w('echo export local function fi esac done source alias cd') },
  sql: { line: '--', block: ['/*', '*/'], ci: true, kw: w('select from where insert into values update delete create table drop alter join left right inner outer on and or not null primary key foreign references order by group having limit as distinct count sum avg min max') },
  json: { json: true, kw: w('true false null') },
  css: { css: true, block: ['/*', '*/'] },
  html: { html: true },
  markdown: { md: true },
  plain: { kw: w('') }
};

const ALIAS = {
  csharp: 'csharp', cs: 'csharp', javascript: 'js', js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', javascriptreact: 'js', typescript: 'js', ts: 'js', tsx: 'js', typescriptreact: 'js',
  python: 'python', py: 'python', java: 'java', kotlin: 'java', kt: 'java', scala: 'java', dart: 'java', swift: 'java',
  c: 'c', cpp: 'c', 'c++': 'c', h: 'c', hpp: 'c', cc: 'c', objc: 'c', go: 'go', rust: 'rust', rs: 'rust', php: 'php', ruby: 'ruby', rb: 'ruby',
  lua: 'lua', shellscript: 'shell', sh: 'shell', bash: 'shell', zsh: 'shell', powershell: 'shell', ps1: 'shell', sql: 'sql',
  json: 'json', jsonc: 'json', css: 'css', scss: 'css', less: 'css', html: 'html', xml: 'html', svg: 'html', vue: 'html', razor: 'html', cshtml: 'html',
  markdown: 'markdown', md: 'markdown', yaml: 'python', yml: 'python', toml: 'python', ini: 'python', dockerfile: 'shell'
};

export function langFor(name, languageId) {
  const id = (languageId || '').toLowerCase();
  if (ALIAS[id]) return ALIAS[id];
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (/^dockerfile$/i.test(name)) return 'shell';
  return ALIAS[ext] || 'plain';
}

// Per-line tokenizer with carried state for block comments / triple strings / html comments.
export function tokenizeLine(line, lang, state) {
  const L = LANGS[lang] || LANGS.plain;
  const out = [];
  let i = 0;
  const push = (text, cls) => { if (text) out.push([text, cls]); };

  if (L.md) return tokenizeMarkdown(line, state);
  if (L.html) return tokenizeHtml(line, state);

  // continue a block comment / triple string from the previous line
  if (state === 'block' && L.block) {
    const end = line.indexOf(L.block[1]);
    if (end < 0) { push(line, 'com'); return { tokens: out, state: 'block' }; }
    push(line.slice(0, end + L.block[1].length), 'com');
    i = end + L.block[1].length;
    state = null;
  } else if (state && state.startsWith('triple')) {
    const q = state.slice(6);
    const end = line.indexOf(q);
    if (end < 0) { push(line, 'str'); return { tokens: out, state }; }
    push(line.slice(0, end + 3), 'str');
    i = end + 3;
    state = null;
  }

  if (L.pre && /^\s*#/.test(line) && i === 0) { push(line, 'ctrl'); return { tokens: out, state: null }; }

  while (i < line.length) {
    const rest = line.slice(i);
    const ch = line[i];
    if (L.line && rest.startsWith(L.line)) { push(rest, 'com'); i = line.length; break; }
    if (L.block && rest.startsWith(L.block[0])) {
      const end = line.indexOf(L.block[1], i + L.block[0].length);
      if (end < 0) { push(rest, 'com'); return { tokens: out, state: 'block' }; }
      push(line.slice(i, end + L.block[1].length), 'com');
      i = end + L.block[1].length;
      continue;
    }
    if (L.triple && (rest.startsWith('"""') || rest.startsWith("'''"))) {
      const q = rest.slice(0, 3);
      const end = line.indexOf(q, i + 3);
      if (end < 0) { push(rest, 'str'); return { tokens: out, state: 'triple' + q }; }
      push(line.slice(i, end + 3), 'str');
      i = end + 3;
      continue;
    }
    if (ch === '"' || ch === "'" || (ch === '`' && L.tpl) || (ch === '$' && line[i + 1] === '"') || (ch === '@' && line[i + 1] === '"')) {
      let j = i + (ch === '$' || ch === '@' ? 2 : 1);
      const q = ch === '$' || ch === '@' ? '"' : ch;
      while (j < line.length && line[j] !== q) { if (line[j] === '\\') j++; j++; }
      const s = line.slice(i, Math.min(line.length, j + 1));
      // JSON keys and CSS-like keys look nicer as attributes
      const after = line.slice(j + 1).trimStart();
      push(s, L.json && after.startsWith(':') ? 'attr' : 'str');
      i = j + 1;
      continue;
    }
    const num = /^(0x[\da-f]+|\d[\d_]*(\.\d+)?(e[+-]?\d+)?[a-z]*)/i.exec(rest);
    if (num && !/\w/.test(line[i - 1] || '')) { push(num[0], 'num'); i += num[0].length; continue; }
    if (L.css) {
      const prop = /^([\w-]+)(\s*:)/.exec(rest);
      if (prop && /^\s*$/.test(line.slice(0, i))) { push(prop[1], 'attr'); i += prop[1].length; continue; }
      const hex = /^#[\da-f]{3,8}\b/i.exec(rest);
      if (hex) { push(hex[0], 'num'); i += hex[0].length; continue; }
    }
    const id = /^[A-Za-z_$@][\w$]*/.exec(rest);
    if (id) {
      const word = id[0];
      const key = L.ci ? word.toLowerCase() : word;
      const next = line.slice(i + word.length).match(/^\s*(.)/);
      let cls = 'plain';
      if (CTRL.has(key)) cls = 'ctrl';
      else if (L.kw && L.kw.has(key)) cls = 'kw';
      else if (word[0] === '@') cls = 'fn';
      else if (next && next[1] === '(') cls = 'fn';
      else if (/^[A-Z][a-z0-9]/.test(word) || /^[A-Z]$/.test(word)) cls = 'type';
      else if (L.css) cls = 'tag';
      push(word, cls);
      i += word.length;
      continue;
    }
    const p = /^[{}()[\];,.<>=+\-*/%!&|^~?:]+/.exec(rest);
    if (p) { push(p[0], 'punct'); i += p[0].length; continue; }
    push(ch, 'plain');
    i++;
  }
  return { tokens: out, state: null };
}

function tokenizeMarkdown(line, state) {
  const out = [];
  if (state === 'fence' || /^\s*```/.test(line)) {
    const toggles = /^\s*```/.test(line);
    out.push([line, 'str']);
    return { tokens: out, state: toggles ? (state === 'fence' ? null : 'fence') : 'fence' };
  }
  const h = /^(#{1,6}\s)(.*)$/.exec(line);
  if (h) { out.push([h[1], 'punct'], [h[2], 'head']); return { tokens: out, state: null }; }
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]*\]\([^)]*\)|^\s*[-*+]\s|^\s*\d+\.\s|^>\s?)/g;
  let last = 0, m;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push([line.slice(last, m.index), 'plain']);
    const t = m[0];
    out.push([t, t.startsWith('`') ? 'str' : t.startsWith('[') ? 'fn' : t.startsWith('**') || t.startsWith('__') ? 'bold' : 'kw']);
    last = m.index + t.length;
    if (!t.length) re.lastIndex++;
  }
  if (last < line.length) out.push([line.slice(last), 'plain']);
  return { tokens: out, state: null };
}

function tokenizeHtml(line, state) {
  const out = [];
  let i = 0;
  if (state === 'com') {
    const e = line.indexOf('-->');
    if (e < 0) return { tokens: [[line, 'com']], state: 'com' };
    out.push([line.slice(0, e + 3), 'com']);
    i = e + 3;
  }
  let inTag = false;
  while (i < line.length) {
    const rest = line.slice(i);
    if (rest.startsWith('<!--')) {
      const e = line.indexOf('-->', i + 4);
      if (e < 0) { out.push([rest, 'com']); return { tokens: out, state: 'com' }; }
      out.push([line.slice(i, e + 3), 'com']); i = e + 3; continue;
    }
    if (!inTag) {
      const tag = /^<\/?[\w:-]+/.exec(rest);
      if (tag) { out.push([tag[0], 'tag']); i += tag[0].length; inTag = true; continue; }
      const text = /^[^<]+/.exec(rest);
      out.push([text ? text[0] : rest[0], 'plain']); i += text ? text[0].length : 1; continue;
    }
    const end = /^\/?>/.exec(rest);
    if (end) { out.push([end[0], 'tag']); i += end[0].length; inTag = false; continue; }
    const str = /^("[^"]*"?|'[^']*'?)/.exec(rest);
    if (str) { out.push([str[0], 'str']); i += str[0].length; continue; }
    const attr = /^[\w:@.-]+/.exec(rest);
    if (attr) { out.push([attr[0], 'attr']); i += attr[0].length; continue; }
    out.push([rest[0], 'punct']); i++;
  }
  return { tokens: out, state: null };
}
