// etsc migrate (#161; antes, etsc convert). Solo con el compilador de esta rama (stage 2): la
// semilla instalada no tiene el subcomando hasta que se regenere.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";

const compiler = process.env.ESTATIC_NATIVE_COMPILER ?? "";
const directory = mkdtempSync(join(root, "build-convert-test-"));
after(() => rmSync(directory, { recursive: true, force: true }));
function convert(source: string, extra: string[] = [], command = "migrate") {
  const input = join(directory, `in-${Math.random().toString(36).slice(2)}.ts`); writeFileSync(input, source);
  return spawnSync(compiler, [command, input, ...extra], { encoding: "utf8", timeout: 120000, env: { ...process.env, ESTC_ROOT: root } });
}

test("etsc migrate: tipos de retorno inferidos de funciones, métodos y async (#161)", { skip: compiler === "" }, () => {
  const r = convert('function add(a: number, b: number) {\n  return a + b;\n}\nfunction greet(name: string) { console.log("hola " + name); }\nfunction pick(flag: boolean) { if (flag) return "si"; return "no"; }\nasync function later(n: number) { return n * 2; }\nclass Counter {\n  count: number = 0;\n  inc() { this.count = this.count + 1; return this.count; }\n  reset() { this.count = 0; }\n}\nprint(add(1, 2), new Counter().inc(), pick(true));\n');
  assert.equal(r.status, 0, r.stderr);
  for (const line of ["function add(a: number, b: number): number {", 'function greet(name: string): void { console.log("hola " + name); }', "function pick(flag: boolean): string {", "async function later(n: number): Promise<number> {", "  inc(): number {", "  reset(): void {"])
    assert.ok(r.stdout.includes(line), line + "\n" + r.stdout);
  assert.match(r.stderr, /convertido: línea 1: add\(\): number/);assert.match(r.stderr, /listo, el resultado pasa --check/);
});
test("etsc migrate: imports de Node a estatic:* y -o escribe el fichero (#161)", { skip: compiler === "" }, () => {
  const output = join(directory, "out.ets");
  const r = convert('import { existsSync } from "node:fs";\nimport * as path from "path";\nimport { local } from "./local";\nprint(existsSync("/"), path.normalize("/a/../b"));\n', ["-o", output]);
  const text = readFileSync(output, "utf8");
  assert.ok(text.includes('from "estatic:fs"') && text.includes('from "estatic:path"') && text.includes('from "./local"'), text);
  assert.equal(r.status, 1, "./local no existe: queda pendiente");assert.match(r.stderr, /pendiente: /);
});
test("etsc migrate: lo que no se puede convertir queda en el informe y sale con 1 (#161)", { skip: compiler === "" }, () => {
  const r = convert("class P {\n  items = [0];\n}\nprint(new P().items.length);\n");
  assert.equal(r.status, 1);assert.match(r.stderr, /pendiente: línea 2: .*'items' necesita tipo/);
  assert.equal(convert("class P {\n  count = 0;\n}\nprint(new P().count);\n").status, 0);
});
test("etsc migrate: los tipos que escribe se vuelven a leer", { skip: compiler === "" }, () => {
  const r = convert(`// ñandú: los acentos no mueven las posiciones
interface Task { id: number; title: string; done: boolean }
type Fn = (n: number) => string;
class Caja<T> { items: T[] = []; todos() { return this.items; } primero() { if (this.items.length == 0) return undefined; return this.items[0]; } }
function crea(id: number, title: string) { return { id, title, done: false }; }
function hechas(xs: Task[]) { return xs.filter((t) => t.done); }
function fns(a: Fn, b: Fn) { return [a, b]; }
function quiza(a: Fn, c: boolean) { if (c) return a; return undefined; }
function mezcla(xs: (number | string)[]) { return xs; }
function mapa(t: Task) { const m = new Map<string, Task[]>(); m.set("ñ", [t]); return m; }
function cajas() { return [new Caja<string>()]; }
function anidado(t: Task) { return { t, xs: [{ a: 1, f: (n: number) => n + 1 }] }; }
function par<A, B>(a: A, b: B) { return { a, b }; }
function tupla(t: Task) { return [1, t.title]; }
function* gen(n: number) { yield { n }; }
async function asin(n: number) { if (n > 0) return { n }; return undefined; }
function letra(k: "a" | "b") { return k; }
print(crea(1, "a").title, par(1, "b").b);
`);
  assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.stdout, /#\d|__|@\d|\$lit/);
  for (const line of ["todos(): T[] {", "primero(): T | undefined {", "function crea(id: number, title: string): { id: number; title: string; done: boolean } {", "function hechas(xs: Task[]): Task[] {", "function fns(a: Fn, b: Fn): ((a0: number) => string)[] {",
    "function quiza(a: Fn, c: boolean): ((a0: number) => string) | undefined {", "function mezcla(xs: (number | string)[]): (number | string)[] {", "function mapa(t: Task): Map<string, Task[]> {", "function cajas(): Caja<string>[] {",
    "function anidado(t: Task): { t: Task; xs: { a: number; f: (a0: number) => number }[] } {", "function par<A, B>(a: A, b: B): { a: A; b: B } {", "function tupla(t: Task): [number, string] {", "function* gen(n: number): Generator<{ n: number }> {",
    "async function asin(n: number): Promise<{ n: number } | undefined> {", 'function letra(k: "a" | "b"): "a" | "b" {'])
    assert.ok(r.stdout.includes(line), line + "\n" + r.stdout);
});
test("etsc migrate: un tipo que no se puede escribir queda pendiente, con el mensaje completo", { skip: compiler === "" }, () => {
  const r = convert('function local() { class Dentro { x: number = 1; } return new Dentro(); }\nfunction rec(n: number) { return rec(n - 1); }\nconst n: number = "x";\n');
  assert.equal(r.status, 1); assert.ok(r.stdout.includes("function local() {") && r.stdout.includes("function rec(n: number) {"), r.stdout);
  assert.match(r.stderr, /pendiente: línea 1: E1002: .*'local'/); assert.match(r.stderr, /pendiente: línea 2: E1002: .*'rec'/); assert.doesNotMatch(r.stderr, /\{\w+\}|\t/);
  const wrong = convert('const n: number = "x";\n'); assert.match(wrong.stderr, /pendiente: línea 1: E3001: .*'number'.*'string'/); assert.doesNotMatch(wrong.stderr, /\{\w+\}/);
});
test("etsc convert sigue funcionando y avisa del nombre nuevo", { skip: compiler === "" }, () => {
  const source = "function f(n: number) { return n; }\nprint(f(1));\n"; const old = convert(source, [], "convert"); const now = convert(source);
  assert.equal(old.status, 0, old.stderr); assert.equal(old.stdout, now.stdout); assert.match(old.stderr, /^aviso: 'etsc convert' ahora se llama 'etsc migrate'\n/); assert.doesNotMatch(now.stderr, /ahora se llama/);
});
