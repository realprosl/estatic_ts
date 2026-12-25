import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --exceptions (#533): throw, try, catch y finally, de extremo a extremo.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const extra = (process.env.ESTATIC_TEST_FLAGS ?? "").split(" ").filter(flag => flag !== "");
const directory = mkdtempSync(join(tmpdir(), "ets-exceptions-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[], cwd = directory) { return spawnSync(etsc, args, { cwd, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function build(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const cpp = file.replace(/\.ts$/, ".cpp");
  const built = run([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...extra, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } }); return { output: ran.stdout, errors: ran.stderr, status: ran.status, cpp: readFileSync(cpp, "utf8") };
}
function rejects(source: string, pattern: RegExp, ...flags: string[]) {
  const checked = run([write(source), "--check", "--no-progress", ...flags]); assert.notEqual(checked.status, 0); assert.match(checked.stderr + checked.stdout, pattern);
}
const sanitize = ["--cxx-flag", "-fsanitize=address,undefined"];
for (const [name, flags] of [["basico", []], ["control", sanitize], ["async", []]] as [string, string[]][]) test(`--exceptions: ${name} hace lo mismo que Node`, () => {
  const source = readFileSync(join(root, `test/exceptions/${name}.ts`), "utf8");
  const file = join(directory, name + ".mts"); writeFileSync(file, "const sleep = (ms: number): Promise<void> => new Promise<void>((done) => { setTimeout(done, ms); });\n" + source);
  const node = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = build(source, "--exceptions", ...flags); assert.equal(ran.output, node.stdout, ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("lo que nadie captura: mensaje en stderr y salida 1", () => {
  for (const source of [
    'print("antes"); throw new TypeError("malo");',
    'function f(n: number): void { if (n == 0) throw new TypeError("malo"); f(n - 1); }\nprint("antes"); f(3);',
    'async function f(): Promise<void> { await sleep(1); throw new TypeError("malo"); }\nprint("antes"); await f();',
    'async function f(): Promise<void> { await sleep(1); throw new TypeError("malo"); }\nprint("antes"); f(); await sleep(20); print("no llega");',
    'print("antes"); setTimeout((): void => { throw new TypeError("malo"); }, 1); try { await sleep(20); } catch (e) { print("no es suyo"); }',
  ]) { const ran = build(source, "--exceptions"); assert.equal(ran.output, "antes\n", source); assert.match(ran.errors, /Uncaught TypeError: malo/); assert.equal(ran.status, 1); }
});
test("al lanzar se libera lo que quedó a medias, una sola vez", () => {
  const ran = build(readFileSync(join(root, "test/exceptions/recursos.ts"), "utf8"), "--exceptions", ...sanitize);
  assert.equal(ran.output, "grande 9\n3 -1\nfin\nfin\n1 0\n7\n7\n7\n5\n3\n", ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("--exceptions con --release, --tree y --auto-ref", () => {
  const source = readFileSync(join(root, "test/exceptions/basico.ts"), "utf8"); const plain = build(source, "--exceptions");
  assert.equal(build(source, "--exceptions", "--release", "--tree", "--auto-ref").output, plain.output);
});
test("sin la opción, throw y try son un error que la menciona y el resto no cambia", () => {
  rejects('function f(): void { throw new Error("x"); }\nf();', /E4501[^]*throw[^]*--exceptions/); rejects("try { print(1); } catch (e) { }", /E4501[^]*try[^]*--exceptions/);
  const source = "function f(xs: number[]): number { return xs.map((x: number): number => x * 2).length; }\nprint(f([1, 2]));"; const off = build(source); const on = build(source, "--exceptions");
  assert.equal(on.cpp.replace(/_[0-9a-f]{12}\b/g, ""), off.cpp.replace(/_[0-9a-f]{12}\b/g, "")); assert.equal(off.cpp.includes("terminate"), false);
});
test("solo se lanzan errores y las rutas del try se comprueban", () => {
  rejects('throw "texto";', /E4502[^]*string[^]*throw new Error/, "--exceptions");
  rejects("function f(): number { try { print(1); } catch (e) { return 1; } }\nprint(f());", /E3004/, "--exceptions");
  rejects("try { print(1); }", /necesita catch o finally/, "--exceptions");
  const box = "class Box { n: number; constructor(n: number) { this.n = n; } }\nfunction eat(b: ptr<Box>): number { return b.n; }\n";
  rejects(box + 'function f(): number { let a: ptr<Box> = new Box(1); try { eat(move(a)); throw new Error("x"); } catch (e) { return a.n; } }\nprint(f());', /E4103/, "--exceptions");
  rejects("function f(x: number | undefined): number { if (x === undefined) return 0; try { x = undefined; } catch { return x; } return 1; }\nprint(f(1));", /E3001/, "--exceptions");
});
test("e instanceof Clase dentro del catch da acceso a sus campos", () => {
  const ran = build(`class ApiError { name: string = "ApiError"; message: string; cause: Error | undefined; status: number; constructor(m: string, s: number) { this.message = m; this.status = s; this.cause = undefined; } toString(): string { return this.name + ": " + this.message; } }
function api(n: number): number { if (n == 1) throw new ApiError("no está", 404); if (n == 2) throw new TypeError("tipo"); return n; }
for (const n of [0, 1, 2]) { try { console.log(api(n)); } catch (e) { if (e instanceof ApiError) { console.log(e.status, e.message); } else if (e instanceof Error) { console.log(e.toString()); } else { console.log(String(e)); } } }
`, "--exceptions");
  assert.equal(ran.output, "0\n404 no está\nTypeError: tipo\n");
});
test("un proyecto sin excepciones recibe Result de una librería que lanza", () => {
  const project = join(directory, "mixto"); const file = (name: string, text: string) => { mkdirSync(dirname(join(project, name)), { recursive: true }); writeFileSync(join(project, name), text); };
  file("estatic.config.json", '{ "entry": "src/main.ts", "aliases": { "libx": "libx" }, "output": { "cpp": "build/main.cpp" }, "compiler": { "flags": ["-fno-exceptions"] } }');
  file("libx/estatic.config.json", '{ "name": "libx", "compiler": { "exceptions": true } }');
  file("libx/src/index.ts", `export function parse(s: string): number { if (s == "") throw new SyntaxError("vacío"); return s.length; }
export function twice(s: string): number { return parse(s) * 2; }
export function safe(s: string): number { try { return parse(s); } catch { return 0; } }
export const arrow = (n: number): string => { if (n < 0) throw new RangeError("neg"); return "n" + n; };
export function act(n: number): void { if (n > 1) throw new Error("act"); }
export class Store { n: number; constructor(n: number) { if (n < 0) throw new RangeError("store"); this.n = n; } get(k: string): number { if (k == "") throw new Error("sin clave"); return this.n; } size(): number { return this.n; } }
export async function load(s: string): Promise<string> { await sleep(1); if (s == "x") throw new TypeError("mal " + s); return s; }
export async function wait(n: number): Promise<void> { await sleep(1); if (n > 1) throw new Error("wait"); }
`);
  file("src/main.ts", `import { parse, twice, safe, arrow, act, Store, load, wait } from "libx/src/index";
const a = parse("hola"); if (a.isOk()) console.log(a.value());
const b: Result<number, Error> = twice(""); if (!b.isOk()) console.log(b.error().name, b.error().message);
const n: number = safe(""); console.log(n, arrow(-1).isOk(), arrow(3).valueOr("z"), act(0).isOk(), act(2).isOk());
const s = new Store(3); if (s.isOk()) { const store = s.value(); console.log(store.get("a").isOk(), store.get("").isOk(), store.size()); }
const l = await load("x"); console.log(new Store(-1).isOk(), l.isOk() ? l.value() : l.error().message);
console.log((await load("y")).valueOr("-"), (await wait(2)).isOk(), (await wait(0)).isOk());
`);
  const ran = run(["run", "--config", "estatic.config.json", "--no-progress", ...extra], project);
  assert.equal(ran.stdout, "4\nSyntaxError vacío\n0 false n3 true false\ntrue false 3\nfalse mal x\ny false true\n", ran.stderr);
  file("src/main.ts", "try { print(1); } catch { }\n"); const checked = run(["--config", "estatic.config.json", "--check", "--no-progress"], project); assert.match(checked.stderr, /E4501/);
});
