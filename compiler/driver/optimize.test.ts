import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --tree (#512) y --explain-perf (#509), de extremo a extremo.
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
