'use strict';
// "Run it for real": runs the finished code with whatever toolchain is installed,
// feeds the user's inputs when the program goes quiet, and turns it into a terminal script.
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WIN = process.platform === 'win32';
const exe = (n) => (WIN ? `${n}.exe` : `./${n}`);
const runExe = (dir, n) => path.join(dir, WIN ? `${n}.exe` : n);

// C/C++: make stdout unbuffered so prompts show up before the program waits for input
const UNBUF_C = '#include <stdio.h>\n__attribute__((constructor)) static void pawplay_unbuffer(void) { setvbuf(stdout, NULL, _IONBF, 0); }\n';

// headers kept in their own folders (include/, src/) need -I so #include "x.h" finds them
const incDirs = (files) => [...new Set(files.filter((x) => /\.(h|hpp|hh|hxx)$/i.test(x)).map((x) => x.includes('/') ? x.slice(0, x.lastIndexOf('/')) : '.'))].map((d) => '-I' + d);
const LANGS = [
  { id: 'python', test: /\.py$/i, tools: [['python3'], ['python'], ['py', '-3']], steps: (t, f) => [{ cmd: [...t, '-u', f], show: `python ${f}` }] },
  { id: 'js', test: /\.(m|c)?js$/i, tools: [['node']], steps: (t, f) => [{ cmd: [...t, f], show: `node ${f}` }] },
  { id: 'ts', test: /\.(m|c)?ts$/i, tools: [['tsx'], ['node', '--experimental-strip-types', '--no-warnings']], steps: (t, f) => [{ cmd: [...t, f], show: t[0] === 'tsx' ? `npx tsx ${f}` : `node ${f}` }] },
  {
    id: 'csharp', test: /\.cs$/i, tools: [['dotnet']], slow: true,
    prepare: (dir, tool) => {
      let major = 8;
      try { major = parseInt(cp.execFileSync(tool[0], ['--version'], { encoding: 'utf8', timeout: 15000 }), 10) || 8; } catch (_) { /* default */ }
      fs.writeFileSync(path.join(dir, 'app.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net${major}.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>disable</Nullable><NoWarn>$(NoWarn);CS8600;CS8602;CS8604;CS8618;CS8625</NoWarn></PropertyGroup></Project>`);
    },
    steps: (t) => [{ cmd: [...t, 'build', '-v', 'q', '-nologo', '-clp:NoSummary'], quiet: true, timeout: 180000 }, { cmd: [...t, 'run', '--no-build', '-v', 'q'], show: 'dotnet run' }]
  },
  {
    id: 'cpp', test: /\.(cpp|cc|cxx|c\+\+)$/i, tools: [['g++'], ['clang++']],
    prepare: (dir) => fs.writeFileSync(path.join(dir, 'pawplay_unbuf.c'), UNBUF_C),
    steps: (t, f, files) => [{ cmd: [...t, '-std=c++17', '-O1', ...incDirs(files), '-x', 'c++', ...files.filter((x) => /\.(cpp|cc|cxx|c\+\+)$/i.test(x)), '-x', 'c', 'pawplay_unbuf.c', '-o', WIN ? 'app.exe' : 'app'], show: `g++ ${f} -o app`, compile: true }, { cmd: ['@app'], show: exe('app') }]
  },
  {
    id: 'c', test: /\.c$/i, tools: [['gcc'], ['clang']],
    prepare: (dir) => fs.writeFileSync(path.join(dir, 'pawplay_unbuf.c'), UNBUF_C),
    steps: (t, f, files) => [{ cmd: [...t, ...incDirs(files), ...files.filter((x) => /\.c$/i.test(x)), 'pawplay_unbuf.c', '-o', WIN ? 'app.exe' : 'app'], show: `gcc ${f} -o app`, compile: true }, { cmd: ['@app'], show: exe('app') }]
  },
  { id: 'java', test: /\.java$/i, tools: [['java']], steps: (t, f) => [{ cmd: [...t, f], show: `java ${f}` }] },
  { id: 'go', test: /\.go$/i, tools: [['go']], slow: true, steps: (t, f) => [{ cmd: [...t, 'run', f], show: `go run ${f}` }] },
  { id: 'rust', test: /\.rs$/i, tools: [['rustc']], steps: (t, f) => [{ cmd: [...t, f, '-o', WIN ? 'app.exe' : 'app'], show: `rustc ${f} -o app`, compile: true }, { cmd: ['@app'], show: exe('app') }] },
  { id: 'ruby', test: /\.rb$/i, tools: [['ruby']], steps: (t, f) => [{ cmd: [...t, '-e', '$stdout.sync = true; load ARGV.shift', f], show: `ruby ${f}` }] },
  { id: 'php', test: /\.php$/i, tools: [['php']], steps: (t, f) => [{ cmd: [...t, f], show: `php ${f}` }] },
  { id: 'lua', test: /\.lua$/i, tools: [['lua'], ['lua5.4'], ['luajit']], steps: (t, f) => [{ cmd: [...t, f], show: `lua ${f}` }] },
  { id: 'bash', test: /\.sh$/i, tools: [['bash']], steps: (t, f) => [{ cmd: [...t, f], show: `bash ${f}` }] },
  { id: 'powershell', test: /\.ps1$/i, tools: [['pwsh', '-NoProfile', '-File'], ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File']], steps: (t, f) => [{ cmd: [...t, f], show: `.\\${f}` }] }
];

const toolCache = new Map();
function findTool(lang) {
  for (const t of lang.tools) {
    const key = t.join(' ');
    if (!toolCache.has(key)) {
      const probeArgs = t[0] === 'go' ? ['version'] : t[0] === 'java' ? ['-version'] : ['--version'];
      const r = cp.spawnSync(t[0], probeArgs, { timeout: 15000, shell: WIN, windowsHide: true });
      toolCache.set(key, !r.error && r.status === 0);
    }
    if (toolCache.get(key)) return t;
  }
  return null;
}

function pickMain(files) {
  const code = files.filter((f) => LANGS.some((l) => l.test.test(f.name)));
  const base = (f) => path.basename(f.name);
  return code.find((f) => /^(main|Main|Program|app|index)\./.test(base(f))) || code.find((f) => /\b(static\s+void\s+Main|def main|func main|fn main|int main|public static void main)\b/.test(f.text)) || code[0] || null;
}

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const esc = (s) => s.replace(/[{}\\]/g, (c) => '\\' + c);

function runStep(step, dir, inputs, onLine) {
  return new Promise((resolve) => {
    const cmd = step.cmd[0] === '@app' ? runExe(dir, 'app') : step.cmd[0];
    const child = cp.spawn(cmd, step.cmd.slice(1), {
      cwd: dir, windowsHide: true, shell: WIN && step.cmd[0] !== '@app' && !/\.exe$/i.test(cmd),
      env: Object.assign({}, process.env, { PYTHONUNBUFFERED: '1', DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1', NO_COLOR: '1', TERM: 'dumb' })
    });
    let cur = '', lastOut = Date.now(), done = false, outputSeen = false;
    const lines = [];
    let errText = '';
    const queue = inputs.slice();
    const flushLine = () => {
      if (/^Picked up (_JAVA_OPTIONS|JAVA_TOOL_OPTIONS)/.test(cur)) { cur = ''; return; }
      lines.push(cur); onLine && onLine(cur); cur = '';
    };
    const take = (buf) => {
      lastOut = Date.now();
      if (lines.length > 400 && !done) { try { child.kill(); } catch (_) {} }
      outputSeen = true;
      for (const ch of buf.toString('utf8').replace(ANSI, '').replace(/\r\n/g, '\n')) {
        if (ch === '\n') flushLine();
        else if (ch !== '\r') cur += esc(ch);
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', (b) => {
      const text = b.toString('utf8').replace(/^Picked up (_JAVA_OPTIONS|JAVA_TOOL_OPTIONS):.*\r?\n?/gm, '');
      errText += text;
      if (text && !step.quiet && !step.compile) take(Buffer.from(text));
    });
    child.on('error', (e) => { errText += e.message; });
    const tick = setInterval(() => {
      if (done) return;
      // the program has gone quiet: it's probably waiting for input
      if (queue.length && Date.now() - lastOut > (outputSeen ? 350 : 2500)) {
        const input = queue.shift();
        try { child.stdin.write(input + '\n'); } catch (_) { /* closed */ }
        cur += `{${input.replace(/[{}]/g, '')}}`;
        flushLine();
        lastOut = Date.now();
      } else if (!queue.length && Date.now() - lastOut > 300) {
        try { child.stdin.end(); } catch (_) { /* closed */ }
      }
    }, 60);
    const limit = setTimeout(() => { if (!done) { try { child.kill(); } catch (_) {} resolve({ lines, code: null, timedOut: true, err: errText }); done = true; clearInterval(tick); } }, step.timeout || 20000);
    child.on('close', (code) => {
      if (done) return;
      done = true; clearInterval(tick); clearTimeout(limit);
      if (cur) flushLine();
      resolve({ lines, code, timedOut: false, err: errText, inputsLeft: queue.length });
    });
  });
}

// files: [{name, text}] (final text of each file in the recording), inputs: ['50', '75', …]
async function runProject(files, inputs, onProgress) {
  const main = pickMain(files);
  if (!main) return { error: 'There is no runnable code file in this recording.' };
  const lang = LANGS.find((l) => l.test.test(main.name));
  const tool = findTool(lang);
  if (!tool) {
    const need = { python: 'Python', js: 'Node.js', ts: 'Node.js 22+ or tsx', csharp: 'the .NET SDK', cpp: 'a C++ compiler (g++ or clang)', c: 'a C compiler (gcc or clang)', java: 'Java 11+', go: 'Go', rust: 'Rust', ruby: 'Ruby', php: 'PHP', lua: 'Lua', bash: 'bash', powershell: 'PowerShell' }[lang.id];
    return { error: `To run ${main.name} for real, install ${need} and make sure it's on your PATH. You can still write the terminal script by hand.` };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pawplay-run-'));
  try {
    // keep the project's folders; refuse anything that would land outside the temp folder
    const rel = (f) => { const r = path.normalize(f.name).replace(/^([/\\])+/, ''); return r.startsWith('..') ? path.basename(f.name) : r; };
    for (const f of files) { const out = path.join(dir, rel(f)); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, f.text); }
    if (lang.prepare) lang.prepare(dir, tool);
    const names = files.map((f) => rel(f).split(path.sep).join('/'));
    const script = [];
    let warning = '';
    for (const step of lang.steps(tool, rel(main).split(path.sep).join('/'), names)) {
      if (onProgress) onProgress(step.quiet ? 'Building…' : step.compile ? 'Compiling…' : 'Running…');
      const r = await runStep(step, dir, step.compile || step.quiet ? [] : inputs);
      if ((step.compile || step.quiet) && r.code !== 0) {
        const msg = (r.err || r.lines.join('\n')).trim().split('\n').slice(0, 12).join('\n');
        return { error: `It didn't ${step.quiet ? 'build' : 'compile'}:\n${msg}` };
      }
      if (step.show) script.push(`$ ${step.show}`);
      if (!step.quiet && !step.compile) {
        script.push(...r.lines.slice(0, 300));
        if (r.timedOut) warning = 'The program was still running after 20 seconds, so it was stopped. If it waits for input, add more inputs.';
        else if (r.inputsLeft) warning = `${r.inputsLeft} input${r.inputsLeft === 1 ? ' was' : 's were'} not needed.`;
      }
    }
    return { script: script.join('\n') + '\n', warning, language: lang.id };
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* temp */ }
  }
}

module.exports = { runProject, pickMain, LANGS };
