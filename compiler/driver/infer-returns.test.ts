import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --infer-returns: el tipo de retorno que falta sale de los return, como en TypeScript.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-infer-returns-")); const fixtures = join(root, "test/infer-returns");
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[], cwd = directory) { return spawnSync(etsc, args, { cwd, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function check(source: string, ...flags: string[]) { const checked = run([write(source), "--check", "--no-progress", ...flags]); return { status: checked.status, text: checked.stderr + checked.stdout }; }
function execute(file: string, ...flags: string[]) {
  const name = join(directory, `b${count++}`); const built = run([file, "--build", "--no-progress", "-o", name + ".cpp", "--binary", name, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  return spawnSync(name, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } });
}
// El tipo deducido cabe en el escrito y al revés (esto último, salvo en genéricas).
function same(declaration: string, call: string, written: string, both = true) {
  const back = both ? `function h(): ${written} { return ${call}; }\nfunction k(z: ReturnType<typeof f>): void { }\nk(h());` : "";
  const checked = check(`${declaration}\nfunction g(z: ${written}): void { }\ng(${call});\n${back}`, "--infer-returns"); assert.equal(checked.status, 0, written + "\n" + checked.text);
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"];
for (const [name, flags] of [["basico", sanitize], ["basico", ["--release", "--tree", "--auto-ref"]], ["recursivas", []], ["clases", sanitize], ["asincronas", sanitize], ["uniones", sanitize]] as [string, string[]][]) test(`--infer-returns: ${name} hace lo mismo que Node${flags.length ? ` (${flags[0]})` : ""}`, () => {
  const folder = join(directory, "node"); mkdirSync(folder, { recursive: true });
  for (const file of readdirSync(fixtures)) writeFileSync(join(folder, file.replace(/\.ts$/, ".mts")), readFileSync(join(fixtures, file), "utf8").replace(/\brc<(\w+)>/g, "$1").replace(/from "\.\/(\w+)"/g, 'from "./$1.mts"'));
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", join(folder, name + ".mts")], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = execute(join(fixtures, name + ".ts"), "--infer-returns", ...flags); assert.equal(ran.stdout, node.stdout, ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("el tipo deducido es el que se escribiría", () => {
  same("function f() { return 1; }", "f()", "number");
  same('function f(a: boolean) { if (a) return 1; return "x"; }', "f(true)", "number | string");
  same("function f(a: boolean) { if (a) return 1; }", "f(true)", "number | undefined");
  same("function f(n: number) { return { id: n, o: { s: \"a\" }, xs: [n] }; }", "f(1)", "{ id: number; o: { s: string }; xs: number[] }");
  same("async function f(n: number) { return [n]; }", "f(1)", "Promise<number[]>", false);
  same("function* f(n: number) { yield n; yield undefined; }", "f(1)", "Generator<number | undefined>");
  same("async function* f(n: number) { yield { n }; }", "f(1)", "AsyncGenerator<{ n: number }>");
  same('function f(k: "a" | "b") { return k; }', 'f("a")', '"a" | "b"');
  same("function f(a: boolean) { if (a) return []; return [\"s\"]; }", "f(true)", "string[]");
  same("function f<T>(x: T) { return { x, xs: [x] }; }", "f<string>(\"a\")", "{ x: string; xs: string[] }", false);
});
test("no se inventa un tipo: lo que no se puede deducir es E3013 en esa función", () => {
  const rejects = (source: string, pattern: RegExp) => { const checked = check(source, "--infer-returns"); assert.notEqual(checked.status, 0, source); assert.match(checked.text, pattern); return checked.text; };
  const chain = rejects("function a(n: number) { return b(n); }\nfunction b(n: number) { return a(n); }\nfunction c(n: number) { return a(n); }\nc(1);", /E3013[^]*'a': depende de lo que devuelve ella misma/); assert.equal(chain.split("error[E3013]").length, 2, chain);
  rejects("class K { m(n: number) { return this.m(n + 1); } }\nnew K().m(1);", /E3013[^]*'m'/);
  rejects("function d(n: number) { if (n == 0) return undefined; return { v: n, next: d(n - 1) }; }\nd(1);", /E3013[^]*'d'/);
  rejects("function e() { return []; }\ne();", /array vacío requiere anotación/);
  rejects("const g = h(); function h() { return g; }", /Inferencia circular/);
  rejects("function f(a: boolean) { if (a) return 1; return \"x\"; }\nconst n: number = f(true);", /E3001[^]*number[^]*string/);
  // Lo que está mal dentro se dice una vez, aunque el cuerpo se recorra más de una.
  const inner = rejects("function f(n: number) { const s: string = n; if (n == 0) return 1; return f(n - 1); }\nf(1);", /E3001/); assert.equal(inner.split("error[").length, 2, inner);
});
test("las firmas sin cuerpo siguen llevando su tipo", () => {
  for (const source of ["interface I { f(x: number); }", "function e(x: number): string;\nfunction e(x: string);\nfunction e(x: number | string) { return \"a\"; }"]) assert.match(check(source, "--infer-returns").text, /E1002/, source);
});
test("sin la opción es E1002, también con la misma caché de sintaxis", () => {
  const source = write("function f(n: number) { return n; }\nprint(f(1));"); const cache = join(directory, "cache");
  for (let round = 0; round < 2; round++) {
    const off = run([source, "--check", "--no-progress", "--cache", cache]); assert.notEqual(off.status, 0); assert.match(off.stderr, /E1002[^]*'f'/);
    const on = run([source, "--check", "--no-progress", "--cache", cache, "--infer-returns"]); assert.equal(on.status, 0, on.stderr);
  }
});
test("cada librería usa el modo de su propia configuración", () => {
  const project = join(directory, "mixto"); const file = (name: string, text: string) => { mkdirSync(dirname(join(project, name)), { recursive: true }); writeFileSync(join(project, name), text); };
  const config = (mode: boolean) => `{ "entry": "src/main.ts", "aliases": { "libx": "libx" }, "output": { "cpp": "build/main.cpp" }${mode ? ', "compiler": { "inferReturns": true }' : ""} }`;
  const library = (mode: boolean) => `{ "name": "libx"${mode ? ', "compiler": { "inferReturns": true }' : ""} }`;
  file("libx/src/index.ts", "export function crea(n: number) { return { n, doble: n * 2 }; }\n");
  file("src/main.ts", 'import { crea } from "libx/src/index";\nfunction suma(n: number): number { return crea(n).doble + 1; }\nprint(suma(2));\n');
  file("estatic.config.json", config(false)); file("libx/estatic.config.json", library(true));
  const ran = run(["run", "--config", "estatic.config.json", "--no-progress"], project); assert.equal(ran.stdout, "5\n", ran.stderr);
  file("estatic.config.json", config(true)); file("libx/estatic.config.json", library(false));
  const off = run(["--config", "estatic.config.json", "--check", "--no-progress"], project); assert.notEqual(off.status, 0); assert.match(off.stderr, /E1002[^]*'crea'/);
  file("src/main.ts", 'import { crea } from "libx/src/index";\nfunction suma(n: number) { return crea(n).doble + 1; }\nprint(suma(2));\n'); file("libx/estatic.config.json", library(true));
  assert.equal(run(["--config", "estatic.config.json", "--check", "--no-progress"], project).status, 0);
});
test("con el tipo escrito, la opción no cambia el código generado", () => {
  const source = write("interface P { x: number }\nfunction f(p: P): number { const o = { a: p.x }; return o.a; }\nfunction g<T>(x: T): T[] { return [x]; }\nprint(f({ x: 1 }) + g(2).length);");
  const code = (...flags: string[]) => { const cpp = join(directory, "igual.cpp"); const built = run([source, "--no-progress", "--unity", "-o", cpp, ...flags]); assert.equal(built.status, 0, built.stderr); return readFileSync(cpp, "utf8"); };
  assert.equal(code("--infer-returns"), code());
});
