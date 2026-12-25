// etsc convert (#161). Solo con el compilador de esta rama (stage 2): la
// semilla instalada no tiene el subcomando hasta que se regenere.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";

const compiler = process.env.ESTATIC_NATIVE_COMPILER ?? "";
const directory = mkdtempSync(join(root, "build-convert-test-"));
after(() => rmSync(directory, { recursive: true, force: true }));
function convert(source: string, extra: string[] = []) {
  const input = join(directory, `in-${Math.random().toString(36).slice(2)}.ts`); writeFileSync(input, source);
  return spawnSync(compiler, ["convert", input, ...extra], { encoding: "utf8", timeout: 120000, env: { ...process.env, ESTC_ROOT: root } });
}

test("etsc convert: tipos de retorno inferidos de funciones, métodos y async (#161)", { skip: compiler === "" }, () => {
  const r = convert('function add(a: number, b: number) {\n  return a + b;\n}\nfunction greet(name: string) { console.log("hola " + name); }\nfunction pick(flag: boolean) { if (flag) return "si"; return "no"; }\nasync function later(n: number) { return n * 2; }\nclass Counter {\n  count: number = 0;\n  inc() { this.count = this.count + 1; return this.count; }\n  reset() { this.count = 0; }\n}\nprint(add(1, 2), new Counter().inc(), pick(true));\n');
  assert.equal(r.status, 0, r.stderr);
  for (const line of ["function add(a: number, b: number): number {", 'function greet(name: string): void { console.log("hola " + name); }', "function pick(flag: boolean): string {", "async function later(n: number): Promise<number> {", "  inc(): number {", "  reset(): void {"])
    assert.ok(r.stdout.includes(line), line + "\n" + r.stdout);
  assert.match(r.stderr, /convertido: línea 1: add\(\): number/);assert.match(r.stderr, /listo, el resultado pasa --check/);
});
test("etsc convert: imports de Node a estatic:* y -o escribe el fichero (#161)", { skip: compiler === "" }, () => {
  const output = join(directory, "out.ets");
  const r = convert('import { existsSync } from "node:fs";\nimport * as path from "path";\nimport { local } from "./local";\nprint(existsSync("/"), path.normalize("/a/../b"));\n', ["-o", output]);
  const text = readFileSync(output, "utf8");
  assert.ok(text.includes('from "estatic:fs"') && text.includes('from "estatic:path"') && text.includes('from "./local"'), text);
  assert.equal(r.status, 1, "./local no existe: queda pendiente");assert.match(r.stderr, /pendiente: /);
});
test("etsc convert: lo que no se puede convertir queda en el informe y sale con 1 (#161)", { skip: compiler === "" }, () => {
  const r = convert("class P {\n  items = [0];\n}\nprint(new P().items.length);\n");
  assert.equal(r.status, 1);assert.match(r.stderr, /pendiente: línea 2: .*'items' necesita tipo/);
  assert.equal(convert("class P {\n  count = 0;\n}\nprint(new P().count);\n").status, 0);
});
