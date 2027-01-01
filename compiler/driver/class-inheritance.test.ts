import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --inheritance (#535): class B extends A. Cada programa de test/class-inheritance hace lo mismo que Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-class-inheritance-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
const env = { ...process.env, ESTC_ROOT: root, ASAN_OPTIONS: "detect_leaks=0" };
function etscRun(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env }); }
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(file: string, flags: string[]): string {
  const base = join(directory, `b${count++}`); const built = etscRun([file, "--build", "--no-progress", "-o", base + ".cpp", "--binary", base, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(base, [], { encoding: "utf8", timeout: 60000, env }); assert.equal(ran.status, 0, ran.stderr); return ran.stdout;
}
const mode = ["--ref-objects", "--inheritance"]; const all = ["--node"]; const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"];
function rejects(source: string, pattern: RegExp, flags: string[] = mode) { const checked = etscRun([write(source), "--check", "--no-progress", ...flags]); assert.notEqual(checked.status, 0, source); assert.match(checked.stderr + checked.stdout, pattern); }
const programs = ["abstracta", "asincrona", "basica", "cierres", "coleccion", "cuentas", "errores", "estado", "genericos", "impresion", "interfaces", "juego", "lista", "mezcla", "modulos/main", "progreso", "tareas", "uniones", "valores"];
const release = ["--release", "--tree", "--auto-ref"];
for (const [name, flags] of [...programs.map((name) => [name, sanitize]), ["basica", release], ["errores", release], ["coleccion", release]] as [string, string[]][]) test(`${name} hace lo mismo que Node (${flags[0]})`, () => {
  const file = join(root, `test/class-inheritance/${name}.ts`);
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  assert.equal(run(file, [...all, ...flags]), node.stdout);
});

const A = "class A { x: number = 1; protected p: number = 2; private q: number = 3; m(n: number): string { return \"a\"; } }\n";
test("hace falta la bandera, y con ella --ref-objects", () => {
  rejects(A + "class B extends A { }", /E4504[\s\S]*--inheritance/, ["--ref-objects"]);
  rejects(A + "class B extends A { }", /E4505[\s\S]*--ref-objects/, ["--inheritance"]);
  rejects("abstract class S { a(): number { return 1; } }", /E4507[\s\S]*--inheritance/, []);
  rejects("class B extends TypeError { }", /E4505/);
});
test("super(…) se llama una vez, como instrucción y antes de usar this", () => {
  rejects(A + "class B extends A { y: number; constructor() { this.y = 1; } }", /E4506.*super.*antes de usar 'this'/);
  rejects(A + "class B extends A { constructor() { } }", /E4506.*tiene que llamar a super/);
  rejects(A + "class B extends A { constructor(a: boolean) { if (a) super(); } }", /E4506.*tiene que llamar a super/);
  rejects(A + "class B extends A { constructor() { super(); super(); } }", /E4506.*una vez/);
  rejects(A + "class B extends A { constructor() { print(this.x); super(); } }", /E4506.*antes de usar 'this'/);
  rejects("class C { m(): void { super.m(); } }", /E4506.*'super'/);
  rejects(A + "class B extends A { m(n: number): string { return super.x + \"\"; } }", /E4506.*'super'/);
  rejects("class P { constructor(n: number) { } }\nclass B extends P { constructor() { super(\"x\"); } }", /E3008/);
});
test("lo que se redefine tiene que encajar", () => {
  rejects(A + "class B extends A { m(n: number): number { return 1; } }", /E4506.*'m' es/);
  rejects(A + "class B extends A { m(n: string): string { return n; } }", /E4506.*'m' es/);
  rejects(A + "class B extends A { override z(): void { } }", /E4506.*override/);
  rejects(A + "class B extends A { x: string = \"\"; }", /E4506.*'x'/);
  rejects(A + "class B extends A { x: number; constructor() { super(); this.x = 2; } }", /E4506.*sin valor/);
  rejects(A + "class B extends A { x(): number { return 1; } }", /E4506.*campo/);
  rejects(A + "class B extends A { private m(n: number): string { return \"\"; } }", /E4506.*público/);
  rejects("class P { m<T>(x: T): T { return x; } }\nclass B extends P { m<T>(x: T): T { return x; } }", /E4506.*parámetros de tipo/);
  rejects("class P { static n: number = 0; }\nclass B extends P { }\nB.n = 5;", /E4506.*static/);
});
test("private, protected y readonly", () => {
  rejects(A + "class B extends A { z(): number { return this.q; } }", /privado 'q'/);
  rejects(A + "class B extends A { q: number = 1; }", /E4506.*privado/);
  rejects(A + "class B extends A { }\nprint(new B().p);", /protegido 'p'/);
  rejects("class P { readonly r: number = 1; }\nclass B extends P { constructor() { super(); this.r = 2; } }", /E3003/);
});
test("clases abstract", () => {
  const S = "abstract class S { abstract a(): number; abstract k: string; }\n";
  rejects(S + "new S();", /E4507.*no se puede crear/);
  rejects(S + "class T extends S { a(): number { return 1; } }", /E4507.*no implementa 'k'/);
  rejects("abstract class S { abstract a(): number; }\nclass T extends S { a(): number { return super.a(); } }", /E4507.*super\.a/);
  rejects("class S { abstract a(): number; }", /E4507.*su clase no/);
  rejects("abstract class S { abstract a(): number { return 1; } }", /E4507.*cuerpo/);
});
test("un campo que el constructor del padre leería antes de tiempo", () => {
  rejects("class P { constructor() { this.i(); } i(): void { } }\nclass B extends P { k: number = 1; i(): void { print(this.k); } }\nnew B();", /E4508.*this\.k/);
  // Lo que se ejecuta más tarde no cuenta.
  assert.equal(run(write("class P { f: () => void; constructor() { this.f = () => this.i(); } i(): void { } }\nclass B extends P { k: number = 7; i(): void { print(this.k); } }\nnew B().f();"), mode), "7\n");
});
test("ciclos y tipos que no encajan", () => {
  rejects("class P extends Q { }\nclass Q extends P { }", /se extiende a sí misma/);
  rejects("interface I { a: number; }\nclass B extends I { }", /E4506.*tiene que ser una clase/);
  rejects(A + "class B extends A { }\nclass C extends A { c: number = 1; }\nconst c: C = new B();", /E3001/);
  rejects(A + "class B extends A { b: number = 1; }\nconst c: B = new A();", /E3001/);
  rejects("class P { v: number = 1; } class D extends P { d: number = 2; }\nconst ds: D[] = [new D()]; const ps: P[] = ds;", /E3001/);
});
test("con --node un Animal[] que guarda un gato en un Dog[] termina con un mensaje al leerlo", () => {
  const base = join(directory, "cov"); const file = write("class P { v: number = 1; } class D extends P { d: number = 2; } class C extends P { }\nconst ds: D[] = [new D()]; const ps: P[] = ds; ps.push(new C()); print(ds[1].v); print(ds[1].d);");
  assert.equal(etscRun([file, "--build", "--no-progress", "-o", base + ".cpp", "--binary", base, "--node", ...sanitize]).status, 0); const ran = spawnSync(base, [], { encoding: "utf8", env }); assert.notEqual(ran.status, 0); assert.match(ran.stderr, /otra clase/);
});
// Cada módulo con su modo: una librería que comparte objetos, sin herencia, y otra que copia.
test("la clase padre puede ser de una librería con refObjects; de una que copia, es un error", () => {
  const project = join(directory, "modos"); for (const [name, refs] of [["comparte", true], ["copia", false]] as [string, boolean][]) {
    mkdirSync(join(project, name), { recursive: true }); writeFileSync(join(project, name, "estatic.config.json"), JSON.stringify({ compiler: { refObjects: refs } }));
    writeFileSync(join(project, name, "index.ts"), `export interface Named { label(): string; }\nexport class Base { n: number = 1; label(): string { return "base" + this.n; } twice(): string { return this.label() + this.label(); } }\nexport function show(b: Base): string { return b.label(); }\nexport function named(x: Named): string { return x.label(); }\n`);
  }
  writeFileSync(join(project, "estatic.config.json"), JSON.stringify({ aliases: { comparte: "comparte", copia: "copia" }, compiler: { refObjects: true, inheritance: true } }));
  const main = join(project, "main.ts"); writeFileSync(main, `import { Base, show, named } from "comparte/index";\nimport * as copia from "copia/index";\nclass Hija extends Base { k: number = 5; label(): string { return "hija" + this.k + super.label(); } }\nconst h = new Hija(); h.n = 3; console.log(show(h), h.twice(), named(h), copia.named(h));`);
  assert.equal(run(main, ["--config", join(project, "estatic.config.json"), ...sanitize]), "hija5base3 hija5base3hija5base3 hija5base3 hija5base3\n");
  writeFileSync(main, `import { Base } from "copia/index";\nclass Hija extends Base { }\nnew Hija();`); const failed = etscRun([main, "--check", "--no-progress", "--config", join(project, "estatic.config.json")]); assert.notEqual(failed.status, 0); assert.match(failed.stderr + failed.stdout, /E4505[\s\S]*refObjects/);
});
