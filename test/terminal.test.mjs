// node test/terminal.test.mjs — terminal script colours/clears and the C# console stand-ins
import assert from 'assert';
import { createRequire } from 'module';
import { parseScript, Terminal } from '../media/live.js';
const require = createRequire(import.meta.url);
const { shimCsharp } = require('../src/runner.js');

// colours split a line into coloured parts and carry over to later lines
let lines = parseScript('$ dotnet run\n\\e[96mBANNER\nstill cyan\\e[0m plain {random}\n\\e[2J\n\\e[1;33mDone\\e[0m');
assert.strictEqual(lines.length, 5);
assert.deepStrictEqual(lines[1].parts, [{ in: false, text: 'BANNER', color: '#7ee8f0', bold: false }]);
assert.strictEqual(lines[2].parts[0].color, '#7ee8f0');
assert.strictEqual(lines[2].parts[1].color, null);
assert.deepStrictEqual(lines[2].parts[2], { in: true, text: 'random' });
assert.ok(lines[3].clear);
assert.strictEqual(lines[4].parts[0].bold, true);
// escaped backslash before e[ stays literal
assert.strictEqual(parseScript('a\\\\e[36m')[0].parts[0].text, 'a\\e[36m');

// after a clear, only what comes later is on screen
const term = new Terminal('$ run\nfirst\n\\e[2J\nsecond');
const end = term.stateAt(term.duration + 10);
assert.strictEqual(end.shown.length, 1);
assert.strictEqual(end.shown[0][0].text, 'second');
assert.ok(end.cleared);
assert.ok(term.stateAt(10).shown.length <= 1 && !term.stateAt(10).cleared);
assert.ok(new Terminal('x'.repeat(80) + '\n😭').widest === 80);

// C# rewrite: calls become PawplayConsole, strings/comments/chars don't
const cs = shimCsharp('Console.Clear(); System.Console.ForegroundColor = ConsoleColor.Red;\n' +
  'var s = "Console.Clear()"; var v = @"a ""Console.Title"" b"; char q = \'"\';\n// Console.ReadKey()\n/* Console.Beep() */ Console.ReadKey(true); Console.WriteLine(Console.Title);');
assert.ok(cs.startsWith('PawplayConsole.Clear(); PawplayConsole.ForegroundColor = ConsoleColor.Red;'));
assert.ok(cs.includes('"Console.Clear()"') && cs.includes('""Console.Title""') && cs.includes('// Console.ReadKey()') && cs.includes('/* Console.Beep() */'));
assert.ok(cs.includes('PawplayConsole.ReadKey(true); Console.WriteLine(PawplayConsole.Title);'));
assert.ok(!/ConsolePawplay|PawplayPawplay/.test(cs));
console.log('terminal tests OK');
