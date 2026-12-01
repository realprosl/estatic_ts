// etsc fmt: solo cambia espacios, es idempotente y no toca lo que no sabe leer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { buildNativeCompiler } from "../build/native-compiler.ts";
import { root } from "../root.ts";

let compiler = "";
const directory = mkdtempSync(join(tmpdir(), "etsc-fmt-"));
before(async () => { compiler = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
const fmt = (args: string[], input = "") => spawnSync(compiler, ["fmt", ...args], { input, encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ESTC_ROOT: root } });

for (const [name, source, expected] of [
  ["sangría, bloques y separación", "function f(a:number,b:string):void{\nif(a>0){\nprint(a);}else{\n    print(b) ;\n}\n}\n", "function f(a: number, b: string): void {\n  if (a>0) {\n    print(a); } else {\n    print(b);\n  }\n}\n"],
  ["switch con case y default", "switch(n){\ncase 1:\nprint(1);\nbreak;\ndefault:\nprint(2);\n}\n", "switch (n) {\n  case 1:\n    print(1);\n    break;\n  default:\n    print(2);\n}\n"],
  ["condiciones, opcionales y tipos de memoria", 'interface I{a?:number;}\nlet t:T*?=g();let u:T^ =h();\nconst r=a>1?-1:b==0?f(x):y;\n', 'interface I { a?: number; }\nlet t: T*? = g(); let u: T^ = h();\nconst r = a>1 ? -1 : b == 0 ? f(x) : y;\n'],
  ["cadenas de métodos y llamadas partidas", "const s=x\n.foo({\na:1,\n})\n.bar();\n", "const s = x\n  .foo({\n    a: 1,\n  })\n  .bar();\n"],
  ["comentarios, plantillas y expresiones regulares intactos", "/* uno\n   * dos */\n// tres   \nconst t=`a  ${ {x:1}.x }\n   b`;const r=/a  [/]=b/g;//fin\n", "/* uno\n * dos */\n// tres\nconst t = `a  ${ {x:1}.x }\n   b`; const r = /a  [/]=b/g; //fin\n"],
  ["líneas en blanco, CRLF y final de fichero", "\n\nlet a=1;\r\n\r\n\r\n\r\nlet b=2;", "let a = 1;\n\nlet b = 2;\n"],
  ["fichero vacío", "", ""],
] as const) test(`etsc fmt: ${name}`, () => {
  const p = fmt(["-"], source);
  assert.equal(p.status, 0, p.stderr); assert.equal(p.stdout, expected);
  assert.equal(fmt(["-"], p.stdout).stdout, p.stdout, "idempotente");
});
test("etsc fmt: los ejemplos y las librerías, idempotente y con --check", () => {
  const copy = join(directory, "corpus"); mkdirSync(copy);
  for (const [from, to] of [["examples", "examples"], ["runtime/lib", "lib"], ["runtime/prelude", "prelude"]]) cpSync(join(root, from!), join(copy, to!), { recursive: true, filter: path => !/\/(types|\.build|build)(\/|$)/.test(path) });
  const before = fmt(["--check", copy]); assert.equal(before.status, 1);
  const p = fmt([copy]); assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /^formateado: /);
  const again = fmt(["--check", copy]); assert.equal(again.status, 0, again.stdout + again.stderr); assert.equal(again.stdout, "");
  // Formatear no cambia lo que hace un programa.
  const run = (file: string) => spawnSync(compiler, ["run", file, "-o", join(directory, "run.cpp"), "--no-progress"], { cwd: directory, encoding: "utf8", timeout: 180000, env: { ...process.env, ESTC_ROOT: root } });
  for (const name of ["closures.ts", "numeric-literal.ts", "type-aliases.ts"]) {
    const original = run(join(root, "examples", name)), formatted = run(join(copy, "examples", name));
    assert.equal(original.status, 0, original.stderr); assert.equal(formatted.stdout, original.stdout);
  }
});
test("etsc fmt: un fichero con errores no se toca; los demás sí", () => {
  const mixed = join(directory, "mixed"); mkdirSync(join(mixed, "node_modules/x"), { recursive: true });
  for (const [file, text] of [["bad.ts", "let a = ;\n"], ["good.ts", "let a=1;\n"], ["types.d.ts", "declare  const x:number;\n"], ["node_modules/x/i.ts", "let a=1;\n"]]) writeFileSync(join(mixed, file!), text!);
  const p = fmt([mixed]); assert.equal(p.status, 1); assert.match(p.stderr, /error\[E\d+\]/);
  assert.equal(readFileSync(join(mixed, "bad.ts"), "utf8"), "let a = ;\n");
  assert.equal(readFileSync(join(mixed, "good.ts"), "utf8"), "let a = 1;\n");
  assert.equal(readFileSync(join(mixed, "types.d.ts"), "utf8"), "declare  const x:number;\n");
  assert.equal(readFileSync(join(mixed, "node_modules/x/i.ts"), "utf8"), "let a=1;\n");
  assert.deepEqual(readdirSync(mixed).sort(), ["bad.ts", "good.ts", "node_modules", "types.d.ts"]);
});
test("etsc fmt: errores de uso", () => {
  for (const args of [[], ["--otra"], ["-", "a.ts"], ["--check", "-"]]) assert.equal(fmt(args).status, 2, args.join(" "));
  assert.equal(fmt([join(directory, "no-existe.ts")]).status, 1);
});
