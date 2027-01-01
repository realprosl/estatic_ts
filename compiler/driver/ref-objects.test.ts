import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --ref-objects (#534, pasos 3 y 4): TypeScript sin ningún rc ni ref hace lo mismo que en Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-refobj-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[], cwd = directory) { return spawnSync(etsc, args, { cwd, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(file: string, ...flags: string[]) {
  const binary = join(directory, `b${count++}`);
  const built = run([file, "--build", "--no-progress", "-o", binary + ".cpp", "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  return spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } });
}
function output(source: string, ...flags: string[]): string { const ran = execute(write(source), "--ref-objects", ...flags); assert.equal(ran.status, 0, ran.stderr); return ran.stdout; }
function rejects(source: string, pattern: RegExp) { const checked = run([write(source), "--check", "--no-progress", "--ref-objects"]); assert.notEqual(checked.status, 0, source); assert.match(checked.stderr + checked.stdout, pattern); }
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"]; const release = ["--release", "--tree", "--auto-ref"];
const fixtures = join(root, "test/ref-objects");
for (const name of readdirSync(fixtures).filter((file) => file.endsWith(".ts")).sort()) for (const flags of ["alias.ts", "interfaces.ts", "closures.ts"].includes(name) ? [sanitize, release] : [sanitize]) test(`--ref-objects: ${name} hace lo mismo que Node (${flags[0]})`, () => {
  const file = join(fixtures, name); const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const modeFlags = name === "interfaces.ts" ? ["--node"] : ["--ref-objects", "--exceptions"];
  const ran = execute(file, ...modeFlags, ...flags); assert.equal(ran.stdout, node.stdout, ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("frontera: un módulo con el modo usa una librería que copia", () => {
  const ran = execute(join(fixtures, "frontera/main.ts"), "--config", join(fixtures, "frontera/estatic.config.json"), "--node", ...sanitize);
  assert.equal(ran.stdout, "5 2 hola true\n3\n2 2,4,9,1\n13 6\n5\n4\n3 9 5\n8 true\n5\n2\n4 25\n", ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("frontera: un módulo que copia usa una clase de una librería con el modo", () => {
  const folder = mkdtempSync(join(directory, "valor-")); writeFileSync(join(folder, "estatic.config.json"), JSON.stringify({ aliases: { lib: join(fixtures, "frontera/compartida") } }));
  writeFileSync(join(folder, "main.ts"), `import { Nodo, busca, make } from "lib/index";
const r = new Nodo(1); r.add(new Nodo(2)).add(new Nodo(3)); const n = busca(r, 3); if (n !== undefined) { n.v = 30; } print(r.suma());
let l = make(); let m = l; m.push(5); print(l.length + " " + m.length); const lista: Nodo[] = [r, new Nodo(7)]; let s = 0; for (const x of lista) s += x.suma(); print(s);`);
  const ran = execute(join(folder, "main.ts"), "--config", join(folder, "estatic.config.json"), ...sanitize); assert.equal(ran.stdout, "33\n2 3\n40\n", ran.stderr);
});
test("console.log y JSON muestran los objetos como Node", () => {
  assert.equal(output(`import JSON from "estatic:json";
class Owner { n: number = 2; } class Dog { name: string = "Toby"; tags: string[] = ["a", "b"]; owner: Owner = new Owner(); me: Dog | undefined = undefined; }
const d = new Dog(); console.log(d); console.log([d.owner, d.owner]); console.log({ a: 1, c: { d: "x" } }); const m = new Map<string, Owner>(); m.set("k", d.owner); console.log(m); console.log(JSON.stringify(d)); d.me = d; console.log(d);
interface Cfg { host: string; ports: number[]; next?: Cfg; } const c = JSON.parse<Cfg>('{"host":"h","ports":[1,2],"next":{"host":"i","ports":[]}}').value(); const p = c.ports; p.push(3); console.log(c);`, ...sanitize),
    "Dog {\n  name: 'Toby',\n  tags: [ 'a', 'b' ],\n  owner: Owner { n: 2 },\n  me: undefined\n}\n[ Owner { n: 2 }, Owner { n: 2 } ]\n{ a: 1, c: { d: 'x' } }\nMap(1) { 'k' => Owner { n: 2 } }\n{\"name\":\"Toby\",\"tags\":[\"a\",\"b\"],\"owner\":{\"n\":2}}\n<ref *1> Dog {\n  name: 'Toby',\n  tags: [ 'a', 'b' ],\n  owner: Owner { n: 2 },\n  me: [Circular *1]\n}\n{ host: 'h', ports: [ 1, 2, 3 ], next: { host: 'i', ports: [] } }\n");
});
test("lo que TypeScript no comprueba (con --node) termina con un mensaje, nunca con memoria inválida", () => {
  const cat = execute(write(`interface Animal { name: string; } class Cat { name: string = "c"; } class Dog { name: string = "d"; bark(): string { return "guau " + this.name; } }
const dogs: Dog[] = [new Dog()]; const animals: Animal[] = dogs; animals.push(new Cat()); console.log(dogs[0].bark()); console.log(dogs[1].bark());`), "--node", ...sanitize);
  assert.equal(cat.stdout, "guau d\n"); assert.equal(cat.status, 1); assert.match(cat.stderr, /otra clase/);
  const gone = execute(write(`class A { n: number = 1; } class H { a: A | undefined = new A(); drop(): void { this.a = undefined; } } const h = new H(); if (h.a !== undefined) { h.drop(); console.log("antes"); console.log(h.a.n); }`), "--ref-objects", ...sanitize);
  assert.equal(gone.stdout, "antes\n"); assert.equal(gone.status, 1); assert.match(gone.stderr, /ahora es undefined/);
});
test("errores al compilar (invarianza estricta sin --node)", () => {
  rejects("class A { n: number = 1; }\nfunction f(a: ref<A>): void { a.n = 2; }", /E4211/);
  rejects("const a: number[] = [1];\nconst b: (number | string)[] = a;", /E3001/);
  rejects("interface Animal { name: string; } class Dog { name: string = \"d\"; }\nconst dogs: Dog[] = [new Dog()]; const animals: Animal[] = dogs;", /E3001/);
});
test("una lista larga se libera sin agotar la pila, y lo que no forma un ciclo se libera", { skip: process.platform !== "linux" }, () => {
  const file = write(`class N { next: N | undefined = undefined; t: string = "un texto largo que va al heap"; } function f(): number { let h = new N(); for (let i = 0; i < 300000; i++) { const n = new N(); n.next = h; h = n; } return h.t.length; } print(f());`); const binary = file + ".bin";
  const built = run([file, "--build", "--ref-objects", "--no-progress", "-o", file + ".cpp", "--binary", binary, ...sanitize]); assert.equal(built.status, 0, built.stderr);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 60000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } }); assert.equal(ran.stdout, "29\n", ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("sin la opción no cambia nada: ni Ref ni su cabecera", () => {
  const file = write("class A { n: number = 1; }\nlet a = new A(); let b = a; b.n = 5; print(a.n + b.n);"); const built = run([file, "--build", "--no-progress", "-o", file + ".cpp", "--binary", file + ".bin"]); assert.equal(built.status, 0, built.stderr);
  assert.equal(spawnSync(file + ".bin", [], { encoding: "utf8" }).stdout, "6\n"); assert.ok(!readFileSync(file + ".cpp", "utf8").includes("ets_ref.hpp"));
});
