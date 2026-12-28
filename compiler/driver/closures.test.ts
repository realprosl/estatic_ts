import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// Closures que comparten variables con su función (#534, paso 2): lo mismo que en Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-closures-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, leaks: boolean, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const cpp = file.replace(/\.ts$/, ".cpp");
  const built = run([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: `detect_leaks=${leaks ? 1 : 0}` } });
  return { output: ran.stdout, errors: ran.stderr, status: ran.status, cpp: readFileSync(cpp, "utf8") };
}
// rc<T> pasa a ser (T).
function plain(source: string): string {
  for (let found = /\brc</.exec(source); found; found = /\brc</.exec(source)) {
    const open = found.index + 2; let depth = 0; let end = open;
    for (; end < source.length; end++) { if (source[end] === "<") depth++; else if (source[end] === ">" && source[end - 1] !== "=" && --depth === 0) break; }
    source = source.slice(0, found.index) + "(" + source.slice(open + 1, end) + ")" + source.slice(end + 1);
  }
  return source;
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"]; const release = ["--release", "--tree", "--auto-ref"];
for (const [name, flags] of [["compartidas", sanitize], ["compartidas", release], ["async", sanitize], ["recorridos", sanitize]] as [string, string[]][]) test(`closures: ${name} hace lo mismo que Node (${flags[0]})`, () => {
  const source = readFileSync(join(root, `test/closures/${name}.ts`), "utf8"); const file = join(directory, name + ".mts");
  writeFileSync(file, "const sleep = (ms: number): Promise<void> => new Promise<void>((done) => { setTimeout(done, ms); });\n" + plain(source));
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = execute(source, false, ...flags); assert.equal(ran.output, node.stdout, ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("lo compartido se libera, también si la closure se usa a sí misma sin salir de la función", { skip: process.platform !== "linux" }, () => {
  const ran = execute(`function counter(): () => string { let s = "un texto largo que va al heap"; return () => { s += "!"; return s; }; }
function walk(n: number): number { const seen: number[] = []; const visit = (d: number): void => { seen.push(d); if (d > 0) visit(d - 1); }; visit(n); return seen.length; }
for (let i = 0; i < 3; i++) { const c = counter(); c(); print(c().length + walk(i)); }`, true, ...sanitize);
  assert.equal(ran.output, "32\n33\n34\n", ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("una closure que no sale de la función sigue capturando por referencia, sin celda", () => {
  const ran = execute("function f(): number { let n = 0; const inc = (): void => { n++; }; inc(); inc(); return n; }\nprint(f());", false);
  assert.equal(ran.output, "2\n"); assert.ok(!/ets::ir::(Scoped)?Cell</.test(ran.cpp));
});
test("usar una variable antes de que tenga valor desde una closure lo dice y termina", () => {
  const ran = execute("function f(): void { const g = (): void => { h(); }; g(); const h = (): void => { print(1); }; }\nf();", false);
  assert.equal(ran.status, 1); assert.match(ran.errors, /antes de que tenga valor/);
});
test("closures const autorrecursivas que escapan no filtran memoria en LSan (Estatic y --node)", { skip: process.platform !== "linux" }, () => {
  const source = `function makeRecursive(base: number): (n: number) => number {
  const f = (n: number): number => n <= 0 ? base : 1 + f(n - 1);
  return f;
}
let total = 0;
for (let i = 0; i < 100; i++) total += makeRecursive(2)(10);
print(total);`;
  const plain = execute(source, true, ...sanitize);
  assert.equal(plain.status, 0, plain.errors);
  assert.equal(plain.output, "1200\n");
  assert.match(plain.cpp, /ets::ir::self_fn</);
  const nodeRun = execute(source, true, "--node", ...sanitize, "--link-flag", "-fsanitize=address,undefined");
  assert.equal(nodeRun.status, 0, nodeRun.errors);
  assert.equal(nodeRun.output, "1200\n");
  assert.match(nodeRun.cpp, /::self\(/);
});
