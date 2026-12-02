'use strict';
// Finds the code files in a project folder for "Type a folder".
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out', 'bin', 'obj', 'target', '.next', '.nuxt', '.svelte-kit', '.cache', '.parcel-cache', 'coverage', '__pycache__', '.venv', 'venv', 'env', '.idea', '.vscode', '.vs', '.gradle', 'vendor', 'Pods', 'DerivedData', '.pytest_cache', '.mypy_cache', '.turbo', 'cmake-build-debug', 'cmake-build-release', 'x64', 'Debug', 'Release']);
const SKIP_FILES = /^(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock|Gemfile\.lock|go\.sum|\.DS_Store|Thumbs\.db|desktop\.ini)$/i;
// never type secrets into a video
const SECRET_FILES = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|credentials(\.json)?|secrets?\.(json|ya?ml|toml)|\.npmrc|\.pypirc|\.netrc)$/i;
const BINARY_EXT = /\.(png|jpe?g|gif|bmp|ico|icns|webp|avif|tiff?|psd|mp[34]|m4a|wav|ogg|flac|webm|mov|avi|mkv|zip|gz|tgz|rar|7z|tar|jar|war|class|dll|exe|so|dylib|a|lib|o|obj|pdb|wasm|pyc|pdf|docx?|xlsx?|pptx?|ttf|otf|woff2?|eot|bin|dat|db|sqlite3?|pawplay|vsix|map)$/i;
const MAX_FILE_BYTES = 200 * 1024;

function scanFolder(root) {
  const keep = [], skipped = [];
  const walk = (dir, rel, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    // files of a folder come before its subfolders, so the project builds up from the top
    for (const e of entries) {
      if (!e.isFile()) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (SECRET_FILES.test(e.name)) { skipped.push({ path: r, why: 'private' }); continue; }
      if (SKIP_FILES.test(e.name) || BINARY_EXT.test(e.name) || /\.min\.(js|css)$/i.test(e.name)) { skipped.push({ path: r, why: 'not code' }); continue; }
      const full = path.join(dir, e.name);
      let size = 0;
      try { size = fs.statSync(full).size; } catch (_) { continue; }
      if (!size) continue;
      if (size > MAX_FILE_BYTES) { skipped.push({ path: r, why: 'too big' }); continue; }
      let text;
      try {
        const buf = fs.readFileSync(full);
        if (buf.subarray(0, 8000).includes(0)) { skipped.push({ path: r, why: 'not code' }); continue; }
        text = buf.toString('utf8');
      } catch (_) { continue; }
      if (!text.trim()) continue;
      keep.push({ path: r, full, text, size });
    }
    if (depth >= 12) return;
    for (const e of entries) {
      if (!e.isDirectory() || SKIP_DIRS.has(e.name) || (e.name.startsWith('.') && e.name !== '.github')) continue;
      walk(path.join(dir, e.name), rel ? `${rel}/${e.name}` : e.name, depth + 1);
    }
  };
  walk(root, '', 0);
  // within each folder, type in the order a person would: page, styles, headers, then the code
  const rank = (f) => (/\.html?$/i.test(f.path) ? 0 : /\.(css|scss|sass|less)$/i.test(f.path) ? 1 : /\.(h|hpp|hh|hxx)$/i.test(f.path) ? 2 : 3);
  const dirOrder = new Map();
  keep.forEach((f, i) => { const d = path.posix.dirname(f.path); if (!dirOrder.has(d)) dirOrder.set(d, dirOrder.size); f.order = i; });
  keep.sort((a, b) => dirOrder.get(path.posix.dirname(a.path)) - dirOrder.get(path.posix.dirname(b.path)) || rank(a) - rank(b) || a.order - b.order);
  return { keep, skipped };
}

// VS Code language ids from file names (good enough for highlighting and running)
function languageFor(p) {
  const ext = (p.split('.').pop() || '').toLowerCase();
  return ({ js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascriptreact', ts: 'typescript', tsx: 'typescriptreact', py: 'python', cs: 'csharp', c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', java: 'java', go: 'go', rs: 'rust', rb: 'ruby', php: 'php', lua: 'lua', sh: 'shellscript', bash: 'shellscript', ps1: 'powershell', html: 'html', htm: 'html', css: 'css', scss: 'scss', less: 'less', json: 'json', md: 'markdown', yml: 'yaml', yaml: 'yaml', xml: 'xml', svg: 'xml', toml: 'toml', sql: 'sql', kt: 'kotlin', swift: 'swift', dart: 'dart', vue: 'vue', svelte: 'svelte' })[ext] || 'plaintext';
}

module.exports = { scanFolder, languageFor };
