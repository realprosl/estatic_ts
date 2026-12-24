import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// W4001: modificar una copia que nadie vuelve a leer. En Node cambiaría el original.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-avisos-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
const run = (args: string[], env: Record<string, string> = {}) => spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root, ...env } });
function write(name: string, source: string): string { const file = join(directory, name); writeFileSync(file, source); return file; }
// Las variables a… pierden el cambio; las b… no (o la copia es lo que se quería).
const program = String.raw`interface Item { name: string; done: boolean; tags: string[]; }
class Cart { items: Item[] = []; total: number = 0; add(i: Item): void { this.items.push(i); } size(): number { return this.items.length; } }
let items: Item[] = [{ name: "a", done: false, tags: [] }]; const m: Map<string, Item> = new Map<string, Item>();
function campo(a1: Item): void { a1.done = true; }
function lista(a2: string[]): void { a2.push("x"); }
function metodo(a3: Cart, i: Item): void { a3.add(i); }
function otroCampo(a4: Item): void { a4.done = true; console.log(a4.name); }
function local(): void { const a5: Item = items[0]; a5.done = true; }
function bucle(): void { for (const a6 of items) a6.done = true; }
function buscar(): void { const a7 = items.find((x: Item): boolean => !x.done); if (a7 != undefined) a7.done = true; }
function mapa(): void { const a8 = m.get("a"); if (a8 != undefined) { a8.done = true; } }
function cadaUno(): void { items.forEach((a9: Item): void => { a9.done = true; }); }
function destructura(): void { const { tags } = items[0]; tags.push("q"); }
async function asinc(a10: Item): Promise<void> { a10.done = true; }
function generica<T>(a11: T[], x: T): void { a11.push(x); }
generica([1], 2); generica(["a"], "b");
// Sin aviso: el cambio se usa, se devuelve o se guarda.
function devuelve(b1: Item): Item { b1.done = true; return b1; }
function imprime(b2: Item): void { b2.done = true; console.log(b2.done); }
function guarda(b3: Item): void { b3.done = true; items.push(b3); }
function vacia(b4: string[]): number { let n: number = 0; while (b4.length > 0) { b4.pop(); n = n + 1; } return n; }
function nueva(): void { const b5: Item = { name: "", done: false, tags: [] }; b5.done = true; }
function porRef(b6: ref<Item>): void { b6.done = true; }
function porRc(b7: rc<Cart>): void { b7.total = 3; }
function ordena(b8: string[]): string { b8.sort(); return b8.join(","); }
function reasigna(b9: string[]): void { b9 = []; }
function ultimo(b10: string[]): string | undefined { return b10.pop(); }
function remete(): void { const b11 = m.get("a"); if (b11 != undefined) { b11.done = true; m.set("a", b11); } }
function cierre(a14: Item): void { const ver = (): void => { console.log(a14.done); }; a14.done = true; ver(); }
function refLocal(): void { const b13: ref<Item> = items[0]; b13.done = true; }
function contador(b14: number): void { b14 = b14 + 1; }
function acumula(b15: string[]): number { for (const i of items) { b15.push(i.name); } return b15.length; }
function capturada(b19: Item): boolean { const pon = (): boolean => { b19.done = !b19.done; return b19.done; }; return pon(); }
function registra(b20: Item): void { const ver = (): void => { b20.done = true; console.log(b20.done); }; ver(); }
interface Socket { fd: number; }
class Conexion { socket: rc<Socket>; abierta: boolean = true; constructor(s: rc<Socket>) { this.socket = s; } avisa(): void { console.log("fin"); } cierra(): void { this.abierta = false; } }
function soloAvisa(b16: Conexion): void { b16.avisa(); }
function cierraCopia(a12: Conexion): void { a12.cierra(); }
const b17: Cart = new Cart(); b17.add(items[0]);
const a13: Item = items[0]; a13.done = true;
const b18: Item = items[0]; b18.done = true;
function leeGlobal(): boolean { return b18.done; }
`;
test("W4001 avisa de cada cambio perdido y solo de esos", () => {
  const checked = run([write("todo.ts", program), "--check", "--no-progress"]); assert.equal(checked.status, 0, checked.stderr);
  const names = [...checked.stderr.matchAll(/aviso\[W4001\]: '(\w+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ["a1", "a10", "a11", "a12", "a13", "a14", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "tags"]);
  assert.match(checked.stderr, /'a1' es una copia: quien llama no verá este cambio\n --> todo\.ts:4:\d+/);
  assert.match(checked.stderr, /'a6' es una copia de cada elemento/); assert.match(checked.stderr, /const a5: ref<T> = \.\.\./);
});
const small = `interface User { name: string; }
function rename(u: User): void { u.name = "Ana"; }
let u: User = { name: "Luis" }; rename(u); console.log(u.name);
`;
test("W4001 no impide compilar, se repite con caché y llega al editor como warning", () => {
  const file = write("uno.ts", small); const first = run(["run", file, "--no-progress"]); assert.equal(first.status, 0, first.stderr); assert.equal(first.stdout, "Luis\n"); assert.match(first.stderr, /aviso\[W4001\]/);
  for (let k = 0; k < 2; k++) assert.match(run([file, "--check", "--no-progress"]).stderr, /aviso\[W4001\]/);
  const json = JSON.parse(run([file, "--check", "--format", "json"]).stdout).flatMap((f: { diagnostics: unknown[] }) => f.diagnostics) as { code: string; severity: string }[];
  assert.deepEqual(json.map((d) => [d.code, d.severity]), [["W4001", "warning"]]);
  assert.match(run([file, "--check"], { ESTC_LANG: "en" }).stderr, /warning\[W4001\]: 'u' is a copy/);
});
test("W4001: el arreglo que propone funciona y quita el aviso", () => {
  const fixed = run(["run", write("dos.ts", small.replace("u: User)", "u: ref<User>)")), "--no-progress"]); assert.equal(fixed.status, 0, fixed.stderr); assert.equal(fixed.stdout, "Ana\n"); assert.doesNotMatch(fixed.stderr, /W4001/);
});
test("W4001 no avisa de una dependencia instalada", () => {
  mkdirSync(join(directory, "dep")); write("dep/.estatic-commit", "abc\n"); write("dep/index.ts", `export function pierde(xs: string[]): void { xs.push("x"); }\n`);
  const checked = run([write("tres.ts", `import { pierde } from "./dep/index";\npierde(["a"]);\n`), "--check", "--no-progress"]); assert.equal(checked.status, 0, checked.stderr); assert.doesNotMatch(checked.stderr, /W4001/);
});
