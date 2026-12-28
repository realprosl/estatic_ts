import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// new Promise((resolve, reject) => …) (#532), de extremo a extremo.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-promises-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string, extension = ".ts"): string { const file = join(directory, `p${count++}${extension}`); writeFileSync(file, source); return file; }
function etscRun(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin");
  const built = etscRun(["build", file, "--no-progress", "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  return spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } });
}
function rejects(source: string, pattern: RegExp) { const checked = etscRun([write(source), "--check", "--no-progress"]); assert.notEqual(checked.status, 0); assert.match(checked.stderr, pattern); }
const shims = "const move = <T>(x: T): T => x;\nconst sleep = (ms: number): Promise<void> => new Promise<void>((done) => { setTimeout(done, ms); });\n";
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"];
for (const [name, flags] of [["basico", sanitize], ["colas", sanitize], ["errores", ["--exceptions"]]] as [string, string[]][]) test(`new Promise: ${name} hace lo mismo que Node`, () => {
  const source = readFileSync(join(root, `test/promises/${name}.ts`), "utf8");
  const node = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", write(shims + source.replace(/rc<(\w+)>/g, "$1"), ".mts")], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = execute(source, ...flags); assert.equal(ran.stdout, node.stdout, ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("una promesa que ya nadie puede resolver no deja el programa colgado", () => {
  const loose = execute('async function never(): Promise<void> { await new Promise(() => { }); print("nunca"); }\nnever(); const p = new Promise<void>((resolve) => { }); print("fin");'); assert.equal(loose.stdout, "fin\n"); assert.equal(loose.status, 0);
  const awaited = execute('print("antes"); await new Promise(() => { }); print("nunca");'); assert.equal(awaited.stdout, "antes\n"); assert.match(awaited.stderr, /unsettled/); assert.equal(awaited.status, 13);
});
test("reject sin que nadie espere la promesa es un error sin capturar", () => {
  const ran = execute('function f(): Promise<void> { return new Promise((resolve, reject) => { setTimeout(() => reject(new RangeError("malo")), 1); }); }\nf(); await sleep(20); print("no llega");', "--exceptions");
  assert.equal(ran.stdout, ""); assert.match(ran.stderr, /Uncaught RangeError: malo/); assert.equal(ran.status, 1);
});
test("los errores de new Promise dicen cómo arreglarlos", () => {
  rejects("const p = new Promise((resolve) => { resolve(3); });\nawait p;", /new Promise<T>/);
  rejects("await new Promise<void>((resolve, reject) => { resolve(); });", /E4501[^]*reject[^]*--exceptions/);
  rejects('await new Promise<number>((resolve) => { resolve("a"); });', /number/);
  rejects("await new Promise<number>();", /requiere una función/);
});
test("donde se espera () => void vale una flecha que devuelve algo", () => {
  const ran = execute(`const ys: number[] = []; function run(f: () => void): void { f(); }
[1, 2].forEach((x) => ys.push(x)); run(() => ys.push(9)); const g: (n: number) => void = (n) => ys.push(n); g(4); let last = 0; run(() => last = 5); setTimeout(() => ys.push(3), 1); await sleep(5); console.log(ys, last);`);
  assert.equal(ran.stdout, "[ 1, 2, 9, 4, 3 ] 5\n", ran.stderr);
});
test("esperar a una función guardada en una constante no es opaco", () => {
  const ran = execute("const wait = (ms: number): Promise<void> => sleep(ms);\nconst p = sleep(1); await wait(1); await p; print(1);"); assert.equal(ran.stdout, "1\n", ran.stderr);
});
test("Promise.any lanza AggregateError cuando fallan todas o la lista está vacía", () => {
  const source = `async function fail(msg: string): Promise<number> { await sleep(1); throw new Error(msg); }
try { await Promise.any([fail("a"), fail("b")]); console.log("no"); } catch (e) { console.log(e.name, e.message); }
const empty: Promise<number>[] = [];
try { await Promise.any(empty); console.log("no2"); } catch (e) { console.log(e.name, e.message); }`;
  const ran = execute(source, "--node", ...sanitize, "--link-flag", "-fsanitize=address,undefined");
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "AggregateError All promises were rejected\nAggregateError All promises were rejected\n", ran.stderr);
});
