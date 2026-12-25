import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// Herencia, parte 1 (#535): interfaces que extienden otras, implements opcional y class X extends Error.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-inheritance-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function build(source: string, ...flags: string[]): string {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin");
  const built = run([file, "--build", "--no-progress", "-o", file.replace(/\.ts$/, ".cpp"), "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } }); assert.equal(ran.status, 0, ran.stderr); return ran.stdout;
}
function rejects(source: string, pattern: RegExp, ...flags: string[]) {
  const checked = run([write(source), "--check", "--no-progress", ...flags]); assert.notEqual(checked.status, 0, source); assert.match(checked.stderr + checked.stdout, pattern);
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"];
for (const [name, flags] of [["interfaces", sanitize], ["bucles", sanitize], ["errores", ["--exceptions", ...sanitize]], ["errores", ["--exceptions", "--release", "--tree", "--auto-ref"]]] as [string, string[]][]) test(`${name} hace lo mismo que Node (${flags[0]} ${flags[1]})`, () => {
  const source = readFileSync(join(root, `test/inheritance/${name}.ts`), "utf8"); const file = join(directory, name + ".mts"); writeFileSync(file, source);
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  assert.equal(build(source, ...flags), node.stdout);
});
// Como en Go: a la clase le basta con tener lo que pide la interfaz.
test("una clase sin implements vale como interfaz en parámetros, arrays, retornos, campos y throw", () => {
  assert.equal(build(`interface Named { name: string; } interface Animal extends Named { sound(): string; legs?: number; }
class Dog { name: string = "Toby"; sound(): string { return "guau"; } } class Cat { name: string = "Michi"; legs: number = 4; sound(): string { return "miau"; } }
class Home { pet: Animal = new Cat(); }
function hear(a: Animal): string { return a.name + " " + a.sound() + " " + (a.legs ?? 0); } function name(n: Named): string { return n.name; } function pick(n: number): Animal { if (n == 0) return new Dog(); return new Cat(); }
const all: Animal[] = [new Dog(), new Cat()]; for (let i = 0; i < all.length; i++) print(hear(all[i]));
print(hear(new Dog())); print(hear(pick(1))); print(name(new Dog())); print(hear(new Home().pet));
class Plain { name: string = "Plain"; message: string = "libre"; cause: Error | undefined = undefined; toString(): string { return "Plain!"; } }
try { throw new Plain(); } catch (e) { print(e.name + " " + e.message + " " + e.toString() + " " + (e instanceof Error)); }`, "--exceptions"), "Toby guau 0\nMichi miau 4\nToby guau 0\nMichi miau 4\nToby\nMichi miau 4\nPlain libre Plain! true\n");
});
test("un método de interfaz que cambia lo que se recorre se sigue rechazando", () => {
  const base = "interface G { go(): void; }\nclass B { go(): void { } }\n";
  rejects(base + "class A { go(): void { list.push(new A()); } }\nlet list: G[] = [new B()];\nfor (const g of list) g.go();", /E4207/);
  rejects("interface G { go(l: ref<G[]>): void; }\nclass A { go(l: ref<G[]>): void { l.push(new A()); } }\nlet list: G[] = [new A()];\nfor (const g of list) g.go(ref(list));", /E4207/);
  // Una clase que guarda en 'go' una función cualquiera: no se sabe qué hace.
  rejects("interface G { go(): void; }\nclass A { go(): void { } }\nclass F { go: () => void; constructor(f: () => void) { this.go = f; } }\nlet list: G[] = [new A()]; const f = new F(() => { list.push(new A()); }); f.go();\nfor (const g of list) g.go();", /E4104/);
});
test("implements solo adelanta el error a la clase", () => {
  const base = "interface N { x: number; go(n: number): string; }\n";
  rejects(base + "class P implements N { x: number = 1; }", /E3011.*'P' no cumple 'N'.*'go'/);
  rejects(base + "class P implements N { x: number = 1; go(n: string): string { return n; } }", /E3011.*'go' es/);
  rejects(base + "interface M extends N { x: string; }", /E3011.*'x' es 'string'/);
  assert.equal(build(base + 'class P { x: number = 1; }\nprint(new P().x);'), "1\n");
});
test("una clase de error propia dentro de un Result, sin --exceptions", () => {
  assert.equal(build(`class Bad extends Error { constructor(readonly at: number) { super("en " + at); this.name = "Bad"; } }
function check(n: number): Result<number, Bad> { if (n > 1) return resultErr<number, Bad>(new Bad(n)); return resultOk<number, Bad>(n); }
const r = check(5); if (!r.isOk()) print(r.error().at + " " + r.error().toString()); else print(r.value());`), "5 Bad: en 5\n");
});
test("lo que no se puede heredar lo dice", () => {
  rejects("interface A extends B { a: number; }\ninterface B extends A { b: number; }", /se extiende a sí misma/);
  rejects("interface A extends Nope { a: number; }", /'Nope' tiene que ser/);
  rejects("class P { x: number = 1; }\nclass S extends P { }", /E4504/);
  rejects("class U extends Error { constructor() { } }", /super/);
});
test("escribir a través de la interfaz en un campo que alguna clase no tiene es un error, no un cambio perdido", () => {
  const file = write("interface A { n?: number; go(): void; }\nclass D { n: number = 4; go(): void { } }\nfunction f(a: ref<A>): void { a.n = 3; }\nlet d: A = new D(); f(ref(d)); print(d.n ?? 0);");
  const built = run([file, "--build", "--no-progress", "-o", file + ".cpp", "--binary", file + ".bin"]); assert.notEqual(built.status, 0); assert.match(built.stderr + built.stdout, /'n' solo se puede leer a través de la interfaz/);
});
