// node tools/folder-tape.js <folder> <out.json> [wpm] [seed]  — the same tape "Type a folder" makes
const fs = require('fs');
const path = require('path');
const { scanFolder, languageFor } = require('../src/folder');
const { generate } = require('../src/generator');
const [root, out, wpm = '75', seed = '7'] = process.argv.slice(2);
const { keep } = scanFolder(root);
const opts = { seed: +seed, wpm: +wpm, typoRate: 0.03, mistakeRate: 0.1, autocomplete: 0.7, nonLinear: 0.3 };
const files = [], events = [];
let offset = 0;
keep.forEach((f, i) => {
  const evs = generate(f.text.replace(/\r\n/g, '\n'), Object.assign({}, opts, { seed: opts.seed + i * 7919 }));
  const id = files.length;
  files.push({ id, name: f.path, languageId: languageFor(f.path), eol: 'lf', initial: '' });
  for (const ev of evs) events.push(Object.assign({}, ev, { f: id, t: ev.t + offset }));
  offset = events[events.length - 1].t + 1500;
});
const name = path.basename(path.resolve(root));
const extra = fs.existsSync(path.join(root, '..', name + '.showcase.txt')) ? { showcase: fs.readFileSync(path.join(root, '..', name + '.showcase.txt'), 'utf8') } : {};
fs.writeFileSync(out, JSON.stringify(Object.assign({ version: 1, kind: 'auto', root: name, name: `Auto · ${name}`, files, events, duration: events[events.length - 1].t }, extra)));
console.log(`${name}: ${files.length} files, ${events.length} events, ${(events[events.length - 1].t / 1000).toFixed(0)}s at 1x`);
