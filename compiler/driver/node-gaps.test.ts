import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// Huecos pequeños del dialecto frente a TypeScript: cada programa hace lo mismo que en Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-node-gaps-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, leaks: boolean, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const cpp = file.replace(/\.ts$/, ".cpp");
  const built = run([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: `detect_leaks=${leaks ? 1 : 0}` } });
  return { output: ran.stdout, errors: ran.stderr, status: ran.status, cpp: readFileSync(cpp, "utf8") };
}
// rc<T> pasa a ser (T).
function plain(source: string): string {
  for (let found = /\brc</.exec(source); found; found = /\brc</.exec(source)) {
    const open = found.index + 2; let depth = 0; let end = open;
    for (; end < source.length; end++) { if (source[end] === "<") depth++; else if (source[end] === ">" && source[end - 1] !== "=" && --depth === 0) break; }
    source = source.slice(0, found.index) + "(" + source.slice(open + 1, end) + ")" + source.slice(end + 1);
  }
  return source;
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"]; const release = ["--release", "--tree", "--auto-ref"];
const programs = ["conversiones", "math", "generadores", "generadores-async", "generadores-interfaz", "arbol", "cache", "campos", "regexp", "anadir-texto", "null", "null-undefined", "null-listas", "longitud", "mezcla", "turnos", "turnos-await", "accesores", "parametros-opcionales", "do-while", "array-fill", "callbacks-cortos", "turnos-arriba", "spread-opcional", "asignar-si-falta", "asignar-campos", "map-iterador", "then", "catch", "numeros", "return-promesa", "yield-async", "imprimir", "imprimir-rc", "flecha-sin-retorno"];
for (const [name, flags] of [...programs.map(name => [name, sanitize]), ["generadores", release], ["null", release], ["then", release], ["catch", release], ["imprimir", release], ["map-iterador", release]] as [string, string[]][]) test(`node-gaps: ${name} hace lo mismo que Node (${flags[0]})`, () => {
  const source = readFileSync(join(root, `test/node-gaps/${name}.ts`), "utf8"); const file = join(directory, name + ".mts"); writeFileSync(file, plain(source));
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = execute(source, false, ...flags, ...(name === "catch" ? ["--exceptions"] : [])); assert.equal(ran.output, node.stdout, ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("JSON escribe y lee null como Node", () => {
  const ran = execute(`import JSON from "estatic:json";
interface P { a: number | null; b?: string; c: (number | null)[] } const p: P = { a: null, c: [1, null] }; console.log(JSON.stringify(p));
const q = JSON.parse<P>('{"a":null,"c":[null,2]}').valueOr(p); console.log(q.a === null, q.a === undefined, q.b === undefined, JSON.stringify(q));`, false, ...sanitize);
  assert.equal(ran.output, '{"a":null,"c":[1,null]}\ntrue false true {"a":null,"c":[null,2]}\n', ran.errors);
});
test("import Number y RegExp a mano siguen valiendo, y sin null escrito un match vacío es undefined", () => {
  const ran = execute(`import Number from "estatic:number"; import RegExp from "estatic:regexp";
console.log(Number("0x1f"), Number.isInteger(2), ["1", "b"].map(Number)); const m = "a".match(/b/); console.log(m === undefined, /b/.exec("a") === undefined);`, false);
  assert.equal(ran.output, "31 true [ 1, NaN ]\ntrue true\n", ran.errors);
});
test("lo que std::regex no tiene lo dice al ejecutar", () => { const ran = execute('console.log("abc".replace(/(?<=a)b/, "x"));', false); assert.equal(ran.status, 1); assert.match(ran.errors, /lookbehind/); });
const T = "class T { xs: number[] = [1]; *g(): Generator<number> { for (const x of this.xs) yield x; } }\nconst t = new T();\n";
const P = "async function p(): Promise<number> { return 1; }\n";
const wrong: [string, string, RegExp][] = [
  ["??= con una llamada a la izquierda", "function f(): number[] { return []; } f()[0] ??= 1;", /A la izquierda de '\?\?='/], ["case null donde no cabe", 'function f(s: string): number { switch (s) { case null: return 1; default: return 2; } } f("a");', /'null' no puede darse aquí/],
  ["switch sin case undefined", "function f(n: 1 | 2 | undefined): number { switch (n) { case 1: return 1; case 2: return 2; } } f(1);", /E3004/], ["Map de una lista vacía", "const m = new Map([]);", /No se sabe el tipo de este Map/],
  ["catch sin excepciones", P + "p().catch(() => 0);", /E4501/], ["then con dos funciones", P + "p().then((v) => v, () => 0);", /encadena \.catch/], ["spread que no completa el tipo", "interface A { a: number } const p: Partial<A> = {}; const x: A = { ...p };", /Falta el campo obligatorio 'a'/],
  ["lista vacía sin tipo", "class A { list = []; }", /'list' necesita tipo/], ["Map vacío sin tipo", "class A { m = new Map(); }", /'m' necesita tipo.*\n?[\s\S]*new Map<string, number>/],
  ["campo undefined", "class A { u = undefined; }", /'u' necesita tipo/], ["campo null", "class A { u = null; }", /'u' necesita tipo/],
  ["Number de un objeto", "class P { x = 1; } console.log(Number(new P()));", /Number\(x\) acepta/], ["Number sin argumento", "console.log(Number());", /Number requiere un argumento/],
  ["s += T | undefined", 'let u: string | undefined = "a"; let s = "b"; if (s === "b") u = undefined; s += u;', /E3001/], ["s += lista", 'let s = "b"; s += [1];', /E3001/], ["n += texto", 'let n = 1; n += "a";', /E3001/],
  ["Math.max de textos", 'Math.max(1, "a", 2);', /E3001/], ["* en un campo", "class A { *x = 3; }", /'\*' solo puede ir delante de un método/], ["generador sin tipo", "class A { *g() { yield 1; } }", /E1002/],
  ["generador devuelto", T + "function f(): Generator<number> { const u = new T(); return u.g(); }", /E4204/], ["generador guardado en una lista", T + "const l = [t.g()];", /E4204/], ["generador en una closure", T + "const f = () => t.g();", /E4204/],
  ["generador de un elemento", T + "const ts: T[] = [t]; for (const x of ts[0].g()) console.log(x);", /E4204.*dentro de un array/], ["modificar lo que se recorre", T + "for (const x of t.g()) { t.xs.push(x); }", /E4207/],
  ["modificar con el generador a medias", T + "const it = t.g(); it.next(); t.xs = []; it.next();", /E4207/],
  ["null donde no cabe", "let n: number = null;", /E3001/], ["null usado sin comprobar", "function f(z: string | null): number { return z.length; } f(null);", /E3002/],
  ["!== undefined no descarta null", "function f(z: string | null | undefined): number { if (z !== undefined) return z.length; return 0; } f(null);", /E3002/],
  ["valor por defecto sobre null", "interface P { a: number | null; } const p: P = { a: null }; const { a = 2 } = p; console.log(a);", /no cubre null/], ["comparar con null lo que siempre está", 'const s = "a"; console.log(s === null);', /siempre tiene valor/],
];
for (const [name, source, expected] of wrong) test(`node-gaps, error: ${name}`, () => { const checked = run([write(source), "--check", "--no-progress"]); assert.notEqual(checked.status, 0); assert.match(checked.stderr + checked.stdout, expected); });
