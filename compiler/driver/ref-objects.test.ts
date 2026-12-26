import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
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
  const ran = execute(file, "--ref-objects", "--exceptions", ...flags); assert.equal(ran.stdout, node.stdout, ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
