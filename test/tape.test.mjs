import { TapeModel } from '../media/tape.js';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { generate } = require('../src/generator.js');
const cs = fs.readFileSync(new URL('./fixtures/Program.cs', import.meta.url), 'utf8');
const py = fs.readFileSync(new URL('./fixtures/app.py', import.meta.url), 'utf8');
const e1 = generate(cs, { seed: 2 }).map((e) => ({ ...e, f: 0 }));
const e2 = generate(py, { seed: 3 }).map((e) => ({ ...e, f: 1, t: e.t + e1.at(-1).t + 1000 }));
const tape = { files: [{ id: 0, name: 'a.cs', initial: '' }, { id: 1, name: 'b.py', initial: '' }], events: e1.concat(e2) };
const m = new TapeModel(tape, { maxIdle: 1500 });
// reference: replay from scratch to time t
const ref = (t) => { const r = new TapeModel(tape, { maxIdle: 1500 }); r.seek(t); return r.texts.join('\u0000') + '|' + r.active + '|' + r.sel; };
let bad = 0;
let x = 1;
for (let i = 0; i < 300; i++) {
  x = (x * 48271) % 2147483647;
  const t = (x / 2147483647) * m.duration;
  m.seek(t);
  if (m.texts.join('\u0000') + '|' + m.active + '|' + m.sel !== ref(t)) bad++;
}
m.seek(m.duration);
if (m.texts[0] !== cs || m.texts[1] !== py) bad++;
console.log(bad ? `tape model FAILED ${bad}` : 'tape model ok: 300 random seeks match a fresh replay, final text exact');
process.exit(bad ? 1 : 0);
