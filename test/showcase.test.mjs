// Showcase script parsing and the automatic showcase
import assert from 'assert';
import { parseShowcase, autoShowcase } from '../media/live.js';

const p = parseShowcase(`
# a comment
click #paw x5
wait 1
key up x2
key Space
type #name Hi!
drag 10% 50% to 90% 50%
click 50% 40%
click .card@3
nonsense here
`);
assert.strictEqual(p.errors, 1);
const kinds = p.actions.map((a) => a.type);
assert.strictEqual(kinds.filter((k) => k === 'click').length, 5 + 1 + 1 + 1); // 5 + type's focus click + 2
assert.deepStrictEqual(p.actions.filter((a) => a.type === 'key').map((a) => a.key), ['ArrowUp', 'ArrowUp', ' ']);
assert.strictEqual(p.actions.filter((a) => a.type === 'char').map((a) => a.ch).join(''), 'Hi!');
assert(p.actions.some((a) => a.type === 'press') && p.actions.some((a) => a.type === 'release'));
assert.deepStrictEqual(p.actions.find((a) => a.sel === '.card'), { type: 'click', t: p.actions.find((a) => a.sel === '.card').t, sel: '.card', n: 3 });
const c50 = p.actions.find((a) => a.type === 'click' && a.x === 0.5); assert.deepStrictEqual([c50.x, c50.y], [0.5, 0.4]);
for (let i = 1; i < p.actions.length; i++) assert(p.actions[i].t >= p.actions[i - 1].t, 'steps are in time order');

const auto = autoShowcase([
  { sel: '#big', tag: 'button', area: 40000 }, { sel: '#b1', tag: 'button', area: 2000 },
  { sel: '#name', tag: 'input', type: 'text', area: 3000 }, { sel: 'a', tag: 'a', area: 500 },
], true, 8, 390, 700);
assert(auto.actions.length > 5);
assert(auto.actions.every((a) => a.t < 8000));
assert(auto.actions.filter((a) => a.sel === '#big').length >= 5, 'the big button gets mashed');
assert(!auto.actions.some((a) => a.sel === 'a'), 'links are left alone');
assert(auto.actions.some((a) => a.type === 'key'));
assert.strictEqual(autoShowcase([], false, 6, 390, 700).actions.filter((a) => a.type === 'move').length, 3);
console.log(`showcase ok: ${p.actions.length} steps over ${(p.end / 1000).toFixed(1)}s; auto made ${auto.actions.length} steps`);
