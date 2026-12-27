import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --unknown (docs/any.md): se guarda cualquier valor y hay que comprobarlo antes de usarlo.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-unknown-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[]) { return spawnSync(etsc, args, { cwd: directory, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function execute(source: string, ...flags: string[]) {
  const file = write(source); const binary = file.replace(/\.ts$/, ".bin"); const built = run([file, "--build", "--no-progress", "-o", file.replace(/\.ts$/, ".cpp"), "--binary", binary, ...flags]); assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = spawnSync(binary, [], { encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } }); return { output: ran.stdout, errors: ran.stderr, status: ran.status };
}
function errors(source: string): string { const checked = run([write(source), "--check", "--no-progress", "--unknown"]); assert.notEqual(checked.status, 0, "tenía que fallar"); return checked.stdout + checked.stderr; }

const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"];
for (const name of readdirSync(join(root, "test/unknown")).sort()) test(`unknown: ${name} hace lo mismo que en Node`, () => {
  const file = join(root, "test/unknown", name); const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(node.status, 0, node.stderr);
  const ran = execute(readFileSync(file, "utf8"), "--node", ...sanitize); assert.equal(ran.output, node.stdout, ran.errors); assert.equal(ran.status, 0, ran.errors);
});
test("solo con --unknown, sin las demás banderas", () => {
  const ran = execute(`function size(v: unknown): number { if (typeof v === "string") return v.length; if (Array.isArray(v)) return v.length; if (typeof v === "object" && v !== null && "n" in v) return Object.keys(v).length; if (typeof v === "number") return v; return -1; }
console.log(size("abc"), size([1, 2]), size({ n: 1, m: 2 }), size(7), size(null), size(true)); const l: unknown[] = [1, "a"]; console.log(l, l[1] === "a", (l[0] as number) + 1);`, "--unknown");
  assert.equal(ran.output, "3 2 2 7 -1 -1\n[ 1, 'a' ] true 2\n", ran.errors);
});
test("usar un unknown sin comprobarlo es un error de compilación", () => {
  for (const use of ["x.a", "x.a()", "x()", "x[0]", "x + 1", "x < 2", "-x"]) assert.match(errors(`const x: unknown = 1;\nconsole.log(${use});`), /E4213/, use);
  assert.match(errors("const x: unknown = 1;\nconst n: number = x;"), /E3001/); assert.match(errors("const x: unknown = [1];\nfor (const v of x) console.log(v);"), /E4213/);
  assert.match(errors("const x: unknown = 1;\nif (typeof x === 'object') console.log(Object.keys(x));"), /E4213/);
});
test("x as T se comprueba al ejecutar", () => {
  const ran = execute("const x: unknown = 'a';\nconst n = x as number;\nconsole.log(n);", "--unknown"); assert.equal(ran.status, 1); assert.match(ran.errors, /se esperaba number y hay string \(p\d+\.ts:2\)/);
});
