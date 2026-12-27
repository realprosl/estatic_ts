import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --any (docs/any.md): los programas de test/any hacen lo mismo que en Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-any-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const cpp = file.replace(/\.ts$/, ".cpp");
  const built = run([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { cwd: directory, encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } });
  return { output: ran.stdout, errors: ran.stderr, status: ran.status, cpp: readFileSync(cpp, "utf8") };
}
function node(source: string): string { const ran = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", write(source).replace(/\.ts$/, ".ts")], { cwd: directory, encoding: "utf8", timeout: 30000 }); assert.equal(ran.status, 0, ran.stderr); return ran.stdout; }
function errors(source: string, ...flags: string[]): string { const checked = run([write(source), "--check", "--no-progress", ...flags]); assert.notEqual(checked.status, 0, "tenía que fallar"); return checked.stdout + checked.stderr; }

const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"]; const released = ["profundo.ts", "clases.ts", "promesas.ts"];
for (const name of readdirSync(join(root, "test/any")).sort()) test(`any: ${name} hace lo mismo que en Node`, () => {
  const source = readFileSync(join(root, "test/any", name), "utf8"); const ran = execute(source, "--node", ...sanitize); assert.equal(ran.output, node(source), ran.errors); assert.equal(ran.status, 0, ran.errors);
  if (released.includes(name)) assert.equal(execute(source, "--node", "--release", "--tree", "--auto-ref").output, ran.output);
});
test("--any sin --ref-objects: lo que entra en un any se copia, y desde ahí se comparte", () => {
  const ran = execute(`class P { x: number = 1; add(n: number): number { this.x = this.x + n; return this.x; } }
const p: P = new P(); const a: any = p; const b: any = a; console.log(a.add(4), b.x, p.x, a === b);
const o: any = { l: [1] }; o.l.push(2); const c = o; c.k = "v"; console.log(o); const l: number[] = o.l; console.log(l.length);
function kind(x: string | any[]): string { if (Array.isArray(x)) return "lista " + x.length; return typeof x; } console.log(kind([1, 2]), kind("a"));`, "--any");
  assert.equal(ran.output, "5 5 1 true\n{ l: [ 1, 2 ], k: 'v' }\n2\nlista 2 string\n", ran.errors);
});
test("salir de un any a un tipo se comprueba y dice dónde, qué se esperaba y qué hay", () => {
  const wrong = execute("const x: any = JSON.parse('{\"a\":[{\"n\":\"dos\"}]}');\nconst list: { n: number }[] = x.a;\nconsole.log(list.length);", "--node");
  assert.equal(wrong.status, 1); assert.match(wrong.errors, /TypeError: se esperaba number en \[0\]\.n y hay string \(p\d+\.ts:2\)/);
  const caught = execute("const x: any = 5;\nfunction f(y: any): string { return y; }\ntry { f(x); } catch (e) { console.log(e instanceof TypeError, (e as Error).message); }", "--node");
  assert.match(caught.output, /^true se esperaba string y hay number \(p\d+\.ts:2\)\n$/);
  const field = execute("class P { x = 1; }\nconst p: any = new P(); p.z = 3;", "--node"); assert.equal(field.status, 1); assert.match(field.errors, /no se puede añadir el campo 'z': P no lo declara/);
});
test("una constante any cuyo valor es un número, un texto o un booleano se compila con ese tipo", () => {
  const spare = execute("const n: any = 5; const s: any = `x${n}`; console.log(n + 1, s.length);", "--node"); assert.equal(spare.output, "6 2\n"); assert.ok(!spare.cpp.includes("ets::ir::Any"));
  const kept = execute("const n: any = 5; console.log(n.nada, n);", "--node"); assert.equal(kept.output, "undefined 5\n");
});
test("sin --any, any no existe y el error dice qué bandera usar", () => {
  assert.match(errors("function f(x: any): void { }\nf(1);"), /E2001[^]*--any/); assert.match(errors("const x: unknown = 1;", "--any"), /E2001[^]*--unknown/);
  assert.match(errors("const f: any = Math.max;", "--node"), /no se puede usar como valor/);
});
test("etsc migrate escribe el tipo del any que sobra y deja los demás", () => {
  const file = write("const n: any = 5;\nconst o: any = { a: 1 };\nconsole.log(n, o);\n"); const migrated = run(["migrate", file]); assert.match(migrated.stdout, /const n: number = 5;\nconst o: any = \{ a: 1 \};/); assert.match(migrated.stderr, /n: any → number/);
});
