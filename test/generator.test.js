const fs = require('fs');
const path = require('path');
const { generate, applyEvents } = require('../src/generator');

const dir = path.join(__dirname, 'fixtures');
const extra = (process.argv[2] || '').split(',').filter(Boolean);
const files = fs.readdirSync(dir).map((f) => path.join(dir, f)).concat(extra);
let runs = 0, fails = 0;
for (const f of files) {
  const want = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (let seed = 1; seed <= 60; seed++) {
    runs++;
    try {
      const ev = generate(want, { seed, typoRate: 0.15, mistakeRate: 0.4, nonLinear: 0.6 });
      const got = applyEvents(ev, '');
      let ok = got === want;
      let lastT = 0;
      for (const e of ev) {
        if (e.t < lastT) { ok = false; console.log('time went backwards', f); break; }
        lastT = e.t;
      }
      if (!ok) { fails++; if (fails < 4) console.log('MISMATCH', path.basename(f), seed); }
    } catch (e) {
      fails++; if (fails < 4) console.log('ERROR', path.basename(f), seed, e.message);
    }
  }
}
const sample = generate(fs.readFileSync(path.join(dir, 'Program.cs'), 'utf8'), { seed: 7 });
console.log(`runs=${runs} fails=${fails} | Program.cs: ${sample.length} events, ${(sample[sample.length - 1].t / 1000).toFixed(1)}s at 1x`);
process.exit(fails ? 1 : 0);
