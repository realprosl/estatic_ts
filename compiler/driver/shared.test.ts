import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// rc<T> de cualquier objeto (#534, paso 1): los programas dan lo mismo que en Node sin los rc.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-shared-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin");
  const built = run([file, "--build", "--no-progress", "-o", file.replace(/\.ts$/, ".cpp"), "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  return spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } });
}
function build(source: string, ...flags: string[]): string { const ran = execute(source, ...flags); assert.equal(ran.status, 0, ran.stderr); return ran.stdout; }
function rejects(source: string, pattern: RegExp) { const checked = run([write(source), "--check", "--no-progress"]); assert.notEqual(checked.status, 0, source); assert.match(checked.stderr + checked.stdout, pattern); }
// rc<T> y constRc<T> pasan a ser (T).
function plain(source: string): string {
  for (let found = /\b(?:constRc|rc)</.exec(source); found; found = /\b(?:constRc|rc)</.exec(source)) {
    const open = found.index + found[0].length - 1; let depth = 0; let end = open;
    for (; end < source.length; end++) { if (source[end] === "<") depth++; else if (source[end] === ">" && source[end - 1] !== "=" && --depth === 0) break; }
    source = source.slice(0, found.index) + "(" + source.slice(open + 1, end) + ")" + source.slice(end + 1);
  }
  return source;
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"]; const release = ["--release", "--tree", "--auto-ref"];
for (const [name, flags] of [["objetos", sanitize], ["objetos", release], ["colecciones", sanitize], ["interfaces", sanitize], ["listas", sanitize], ["opcionales", sanitize]] as [string, string[]][]) test(`rc: ${name} hace lo mismo que Node (${flags[0]})`, () => {
  const source = readFileSync(join(root, `test/shared/${name}.ts`), "utf8"); const file = join(directory, name + ".mts");
  writeFileSync(file, "const sleep = (ms: number): Promise<void> => new Promise<void>((done) => { setTimeout(done, ms); });\n" + plain(source));
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  assert.equal(build(source, ...flags), node.stdout);
});
const animal = "interface Animal { name: string; }\nclass Dog { name: string = \"Toby\"; legs: number = 4; }\n";
test("rc: una copia no pasa por el objeto compartido", () => {
  rejects(animal + "const d = new Dog();\nconst s: rc<Dog> = d;", /E3001/);
  rejects(animal + "const s: rc<Dog> = new Dog();\nprint(s == new Dog());", /E3012/);
  rejects(animal + "const l: rc<rc<Dog>[]> = [];\nconst a: rc<rc<Animal>[]> = l;", /E3001/);
  rejects(animal + "const c: constRc<Dog> = new Dog();\nconst a: rc<Animal> = c;", /E3001/);
});
test("rc: weak sobre una interfaz sigue al objeto, no a la vista", () => {
  assert.equal(build(animal + `function weaken(d: rc<Dog>): weak<Animal> { const view: rc<Animal> = d; return view; }
function gone(): weak<Animal> { const d: rc<Animal> = new Dog(); return d; }
const d: rc<Dog> = new Dog(); const w = weaken(d).deref(); print(w !== undefined && w === d); print(gone().deref() === undefined);`, ...sanitize), "true\ntrue\n");
});
test("rc: JSON y copias de una interfaz que también guarda clases", () => {
  assert.equal(build(`import JSON from "estatic:json";
interface Item { id: number; note?: string; } class Big { id: number = 7; extra: boolean = true; }
const big: rc<Big> = new Big(); const seen: rc<Item> = big; seen.id = 8; print(big.id);
const one: Item = { id: 1, note: "n" }; let two = one; two.id = 2; print(JSON.stringify([one, two])); const back = JSON.parse<Item>('{"id":5}'); if (back.isOk()) print(back.value().id); print(Object.keys(one).join());`, ...sanitize), '8\n[{"id":1,"note":"n"},{"id":2,"note":"n"}]\n5\nid,note\n');
});
test("rc: asignar un campo que la clase no tiene termina con un mensaje, no se pierde", () => {
  const ran = execute('interface Text { body: string; extra?: string; }\nclass Page { body: string = "p"; }\nconst o: rc<Text> = { body: "o" }; const t: rc<Text> = new Page(); o.extra = "a"; print(o.extra ?? ""); t.extra = "b"; print("no");');
  assert.equal(ran.stdout, "a\n"); assert.equal(ran.status, 1); assert.match(ran.stderr, /no se puede asignar 'extra'/);
});
test("rc: instanceof en una unión y lo estrechado tras asignar", () => {
  assert.equal(build(`class A { n: number = 1; } class B { m: number = 2; next: rc<B> | undefined = undefined; }
const a: rc<A> = new A(); const l: (rc<A> | rc<B>)[] = [a]; const e = l[0]; if (e instanceof A) e.n = 7; print(a.n);
const b: rc<B> = new B(); b.next = new B(); if (b.next !== undefined) { b.next.m = 5; print(b.next.m); } let c: rc<B> | undefined = b; let k = 0; while (c !== undefined) { k++; c = c.next; } print(k);`), "7\n5\n2\n");
});
test("rc de un array de funciones", () => {
  assert.equal(build(`const fs: rc<((n: number) => number)[]> = []; function add(l: rc<((n: number) => number)[]>, k: number): void { l.push((n: number) => n + k); }
add(fs, 1); add(fs, 10); print(fs.length + fs[1](5)); function each(l: constRef<((n: number) => number)[]>): number { let t = 0; for (const f of l) t += f(1); return t; } const l: ((n: number) => number)[] = [(n: number) => n]; print(each(l));`), "17\n1\n");
});
