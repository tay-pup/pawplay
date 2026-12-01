const { runProject } = require('../src/runner');
const progs = {
  'guess.py': `secret = 68\ntries = 0\nprint("Guess my number (1-100)!")\nwhile True:\n    g = int(input("> "))\n    tries += 1\n    if g == secret:\n        print(f"Got it in {tries} tries!")\n        break\n    print("Nope, go higher." if g < secret else "Nope, go lower.")\n`,
  'main.c': `#include <stdio.h>\nint main(void){ int a,b; printf("a = "); scanf("%d",&a); printf("b = "); scanf("%d",&b); printf("a + b = %d\\n", a+b); return 0; }\n`,
  'main.cpp': `#include <iostream>\n#include <string>\nint main(){ std::string name; std::cout << "What's your name? "; std::getline(std::cin, name); std::cout << "Hi, " << name << "! {braces} ok" << std::endl; }\n`,
  'Main.java': `import java.util.Scanner;\npublic class Main { public static void main(String[] a){ Scanner s = new Scanner(System.in); System.out.println("Name?"); String n = s.nextLine(); System.out.println("Hello " + n); } }\n`,
  'main.go': `package main\nimport "fmt"\nfunc main(){ for i := 1; i <= 3; i++ { fmt.Println("tick", i) } }\n`,
  'main.rs': `use std::io::{self, Write};\nfn main(){ print!("Number: "); io::stdout().flush().unwrap(); let mut s = String::new(); io::stdin().read_line(&mut s).unwrap(); let n: i32 = s.trim().parse().unwrap(); println!("Doubled: {}", n * 2); }\n`,
  'app.rb': `print "Your name: "\nname = gets.chomp\nputs "Hey #{name}!"\n`,
  'index.php': `<?php\necho "Lucky number: " . (3 * 7) . "\\n";\n`,
  'app.js': `const rl = require('readline').createInterface({ input: process.stdin });\nprocess.stdout.write('Pick a colour: ');\nrl.on('line', (l) => { console.log('You picked ' + l); rl.close(); });\n`,
  'app.ts': `const add = (a: number, b: number): number => a + b;\nconsole.log("2 + 3 =", add(2, 3));\n`,
  'run.sh': `echo "Building..."\nfor i in 1 2 3; do echo "step $i done"; done\n`
};
const inputs = { 'guess.py': ['50', '75', '62', '68'], 'main.c': ['4', '5'], 'main.cpp': ['Tay'], 'Main.java': ['Tay'], 'main.rs': ['21'], 'app.rb': ['Tay'], 'app.js': ['pink'] };
(async () => {
  let fails = 0;
  for (const [name, text] of Object.entries(progs)) {
    const t0 = Date.now();
    const r = await runProject([{ name, text }], inputs[name] || []);
    const ok = r.script && !r.error;
    if (!ok) fails++;
    console.log(`--- ${name} (${Date.now() - t0}ms) ${ok ? 'OK' : 'FAILED'} ${r.warning || ''}`);
    console.log((r.script || r.error).trimEnd());
  }
  process.exit(fails ? 1 : 0);
})();
