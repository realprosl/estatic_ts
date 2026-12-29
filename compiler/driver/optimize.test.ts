import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --tree (#512), --auto-ref y --explain-perf (#509), de extremo a extremo.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-optimize-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root } }); }
function build(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const cpp = file.replace(/\.ts$/, ".cpp");
  const built = run([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000 }); return { output: ran.stdout, status: ran.status, cpp: readFileSync(cpp, "utf8"), size: statSync(binary).size };
}
const program = `interface Figura { area(): number; nombre(): string; }
class Cuadrado { lado: number = 2; area(): number { return this.lado * this.lado; } nombre(): string { return "METODO_SIN_USO"; } }
function funcionMuerta(): string { return "FUNCION_SIN_USO"; }
export function exportadaMuerta(): string { return funcionMuerta() + "EXPORTADA_SIN_USO"; }
const arrowViva = (n: number): number => n + 1;
export const arrowMuerta = (n: number): string => "ARROW_SIN_USO" + numberToString(arrowViva(n));
const listaMuerta: string[] = ["LISTA_SIN_USO"];
function conEfecto(): number { print("efecto"); return 3; }
const nadieLaLee: number = conEfecto();
const f: Figura = new Cuadrado();
print(numberToString(arrowViva(1) + f.area()));
`;
test("--tree quita lo que nadie usa y conserva los efectos (#512)", () => {
  const normal = build(program); const tree = build(program, "--tree");
  assert.equal(tree.output, "efecto\n6\n"); assert.equal(tree.output, normal.output); assert.equal(tree.status, normal.status);
  for (const text of ["METODO_SIN_USO", "FUNCION_SIN_USO", "EXPORTADA_SIN_USO", "ARROW_SIN_USO", "LISTA_SIN_USO"]) assert.equal(tree.cpp.includes(text), false, text);
  assert.ok(tree.size < normal.size / 2, `${tree.size} frente a ${normal.size}`);
});
test("--tree sigue callbacks, globales mutables, genéricos y async (#512)", () => {
  const source = `let contador: number = 0;
const sumar = (n: number): void => { contador += n; };
const ops: ((n: number) => void)[] = [sumar];
function aplica<T>(x: T, g: (v: T) => string): string { return g(x); }
async function lee(): Promise<string> { return "async"; }
async function main(): Promise<void> {
  for (const op of ops) op(5);
  print(numberToString(contador)); print(aplica<number>(2, (v: number): string => "v" + numberToString(v))); print(await lee());
}
main();
`;
  assert.equal(build(source, "--tree", "--release").output, "5\nv2\nasync\n");
});
test("--tree con --shared conserva las funciones @dlexport (#512)", () => {
  const file = write(`function muerta(): string { return "MUERTA"; }
@dlexport("doble") function doble(n: number): number { return n * 2; }
`); const library = join(directory, "lib.so");
  const built = run([file, "--build", "--shared", "--tree", "--no-progress", "-o", join(directory, "lib.cpp"), "--binary", library]); assert.equal(built.status, 0, built.stderr);
  const cpp = readFileSync(join(directory, "lib.cpp"), "utf8"); assert.ok(cpp.includes("int doble(")); assert.equal(cpp.includes("MUERTA"), false);
});
const copies = `interface Item { title: string; }
class Caja { xs: Item[]; constructor(xs: Item[]) { this.xs = xs; } }
function cuenta(xs: Item[]): number { return xs.length; }
function cambia(xs: Item[]): number { xs.push({ title: "ñ" }); return xs.length; }
function devuelve(xs: Item[]): Item[] { return xs; }
function escalar(n: number): number { return n; }
const items: Item[] = [{ title: "á" }];
print(numberToString(cambia(items) + devuelve(items).length + new Caja(items).xs.length + escalar(1)));
for (let k: number = 0; k < 2; k++) { print(numberToString(cuenta(items))); }
print(numberToString(items.length));
`;
test("--explain-perf lista solo las copias evitables, con posición y arreglo (#509)", () => {
  const report = run([write(copies), "--explain-perf", "--no-progress"]); assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /:9:67: items se copia entero al llamar a cuenta, en cada vuelta del bucle \(Item\[\]\)/);
  assert.match(report.stdout, /decláralo xs: constRef<Item\[\]> en .*:3:17/); assert.match(report.stdout, /\n1 copia evitable\n$/);
});
test("--explain-perf: aplicar el arreglo quita la línea (#509)", () => {
  const report = run([write(copies.replace("cuenta(xs: Item[])", "cuenta(xs: constRef<Item[]>)")), "--explain-perf", "--no-progress"]);
  assert.equal(report.status, 0, report.stderr); assert.match(report.stdout, /^Sin copias evitables/);
});
test("async con una conversión deducida a entero compila (#513)", () => {
  assert.equal(build(`function rec(xs: number[], n: number): number { if (n == 0) { return xs.length; } return rec(xs, n - 1); }
async function main(): Promise<void> { const a: number[] = [1]; print(numberToString(rec(a, 2))); }
main();
`).output, "1\n");
});
// Cada función lee su copia mientras algo cambia el original por otro lado. Con una
// referencia de más saldría otro número, o se leería memoria liberada.
const aliases = String.raw`interface Item { name: string; tags: string[]; }
class Box { items: string[] = ["a"]; list: Item[] = []; }
let g: string[] = ["a"];
const r: rc<Box> = new Box(); const r2: rc<Box> = r;
function viaRc(b: rc<Box>, xs: string[]): number { b.items.push("k"); return xs.length; }
print("rc " + numberToString(viaRc(r2, r.items)));
function viaGlobal(xs: string[]): number { g.push("b"); return xs.length; }
print("global " + numberToString(viaGlobal(g)));
function pushes(): void { g.push("z"); }
function viaInner(xs: string[]): number { pushes(); return xs.length; }
print("interna " + numberToString(viaInner(g)));
function viaCallback(xs: string[], f: () => void): number { f(); return xs.length; }
print("callback " + numberToString(viaCallback(g, pushes)));
function count(xs: string[], extra: number): number { return xs.length + extra; }
function grow(): number { g.push("w"); return 0; }
print("argumento " + numberToString(count(g, grow())));
print("normal " + numberToString(count(g, 0)));
class C { items: string[] = ["a"]; n: number = 0; add(xs: string[]): number { this.items.push("z"); return xs.length; } look(xs: string[]): number { this.n = this.n + 1; return xs.length; } go(): number { return this.add(this.items) + this.look(this.items); } }
const c: C = new C(); print("this " + numberToString(c.go())); print("metodo " + numberToString(c.add(c.items)));
function swap(b: rc<Box>, i: Item): string { b.list = []; return i.name; }
r.list.push({ name: "un nombre bastante largo para el montón", tags: ["t"] }); print("destruye " + swap(r2, r.list[0]));
interface Shape { poke(): void; } class P { poke(): void { g = []; } }
function viaInterface(xs: string[], s: Shape): number { s.poke(); return xs.length; }
const s: Shape = new P(); print("interfaz " + numberToString(viaInterface(g, s)));
g = ["1", "2", "3"];
function each(xs: string[]): number { let t: number = 0; ["a", "b"].forEach((q: string): void => { g.push(q); }); for (const x of xs) t = t + x.length; return t; }
print("forEach " + numberToString(each(g)));
function forward(xs: string[]): number { return count(xs, 1); }
print("reenvía " + numberToString(forward(g)));
function twice(a: string[], b: string[]): number { return a.length * 10 + b.length; }
const m: string[] = ["x", "y"]; print("doble " + numberToString(twice(m, m)));
function names(i: Item, sep: string): string { return i.name + sep + i.tags.join(sep); }
const it: Item = { name: "n", tags: ["p", "q"] }; print(names(it, "-")); print(names({ name: "t", tags: [] }, "+"));
function rec(xs: string[], n: number): number { if (n >= xs.length) return 0; return xs[n].length + rec(xs, n + 1); }
print("recursiva " + numberToString(rec(g, 0)));
async function asinc(xs: string[]): Promise<number> { g.push("as"); return xs.length; }
async function main(): Promise<void> { const own: string[] = ["e"]; print("async " + numberToString(await asinc(g)) + " " + numberToString(count(own, 1))); print(numberToString(own.length)); }
main();
`;
test("--auto-ref no cambia el resultado aunque el original cambie durante la llamada", () => {
  const plain = build(aliases, "--unity"); const lent = build(aliases, "--unity", "--auto-ref", "--cxx-flag", "-fsanitize=address", "--link-flag", "-fsanitize=address"); const both = build(aliases, "--auto-ref", "--tree");
  assert.equal(plain.status, 0); assert.equal(lent.status, 0); assert.equal(lent.output, plain.output); assert.equal(both.output, plain.output);
  assert.match(plain.output, /^rc 1\nglobal 1\ninterna 2\n/);
  const declared = (name: string) => lent.cpp.match(new RegExp(`ir_f_${name}_[0-9a-f]+\\((.*)\\);`))?.[1] ?? "";
  for (const name of ["count", "forward", "twice", "names", "rec", "look"]) assert.match(declared(name), /const [^,]*& a/, name);
  for (const name of ["viaRc", "viaGlobal", "viaInner", "viaCallback", "viaInterface", "swap", "add", "each"]) assert.doesNotMatch(declared(name), /const /, name);
  assert.doesNotMatch(plain.cpp, /Lent</);
});
test("--auto-ref: --explain-perf solo lista lo que queda por quitar", () => {
  const report = run([write(copies), "--explain-perf", "--auto-ref", "--no-progress"]); assert.equal(report.status, 0, report.stderr); assert.match(report.stdout, /^Sin copias evitables/);
});
test("Hito 5 codegen: rangeLoops en --node (Rc<array>, <=, paso invariante, boolean[]), literales i64 y forwarding de loads", () => {
  const source = `const n = 6;
const a: number[] = [1, 2, 3, 4, 5, 6];
let sum = 0;
for (let j = 0; j < n; j = j + 1) sum += a[j];
const flags: boolean[] = [false, false, false, false, false, false, false];
const step = 2;
for (let j = 0; j <= n; j = j + step) flags[j] = true;
let marked = 0;
for (let j = 0; j <= n; j = j + 1) if (flags[j]) marked++;
const base = "x".repeat(64);
let cur = "";
for (let i = 0; i < 1000; i++) cur = base;
console.log(sum, marked, cur.length);
`;
  const ran = build(source, "--node", "--unity");
  assert.equal(ran.status, 0);
  assert.equal(ran.output, "21 4 64\n");
  assert.match(ran.cpp, /ETS_VECTORIZE/);
  assert.match(ran.cpp, /ets::ir::raw_item\(/);
  assert.match(ran.cpp, /ets_step>0/);
  assert.match(ran.cpp, /< 1000LL\)/);
  assert.doesNotMatch(ran.cpp, /< static_cast<double>\(1000(\.0)?\)\)/);
  // Forwarding directo de load a store (`cur = base`): sin copia intermedia a temporal vN.
  assert.match(ran.cpp, /(?:p\d+|ir_g_[0-9a-f]+)\.set\((?:p\d+|ir_g_[0-9a-f]+)\.get\(\)\);/);
});
test("IR const-fold: pliega aritmética, strings constantes y simplifica branch constante a jump", () => {
  const source = `function calc(): string {
  const n: number = 2 + 3 * 4;
  const msg: string = "res=" + "ok";
  if (!(1 == 2)) {
    return msg + ":" + String(n);
  }
  return "muerto";
}
print(calc());
`;
  const ran = build(source, "--unity");
  assert.equal(ran.status, 0);
  assert.equal(ran.output, "res=ok:14\n");
  assert.match(ran.cpp, /"res=ok"/);
  assert.match(ran.cpp, /14\.0|14/);
});
test("IR const-fold: propagación local store/load y DCE de instrucciones puras", () => {
  const source = `function compute(): number {
  const a: number = 1.5;
  const b: number = a + 2.5;
  const c: number = b * 2;
  const unused: number = 111 + 222;
  return c;
}
print(String(compute()));
`;
  const ran = build(source, "--unity");
  assert.equal(ran.status, 0);
  assert.equal(ran.output, "8\n");
  assert.match(ran.cpp, /8\.0|8/);
  assert.match(ran.cpp, /333\.0|333/);
  assert.doesNotMatch(ran.cpp, /111\.0/);
  assert.doesNotMatch(ran.cpp, /222\.0/);
});


