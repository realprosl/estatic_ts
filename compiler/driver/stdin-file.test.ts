import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-stdin-reg-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));

function run(args: string[], input?: string) {
  return spawnSync(etsc, args, {
    cwd: directory,
    encoding: "utf8",
    timeout: 300000,
    input,
    env: { ...process.env, ESTC_ROOT: root },
  });
}

test("driver: --stdin-file analiza un fichero que aún no existe en disco (#491)", () => {
  const unsaved = join(directory, "nuevo.ts");
  const ok = run(["--check", "--format", "json", "--stdin-file", unsaved, unsaved], "const a: number = 1;\n");
  assert.equal(ok.status, 0, ok.stderr);
  const files = JSON.parse(ok.stdout) as { file: string; diagnostics: { code: string; message: string }[] }[];
  const entry = files.find((f) => f.file.endsWith("nuevo.ts"));
  assert.ok(entry, ok.stdout);
  assert.deepEqual(entry.diagnostics, []);

  // También con ruta relativa y con error real en el texto de stdin.
  const bad = run(["--check", "--format", "json", "--stdin-file", "sin-guardar.ts", "sin-guardar.ts"], "const a: number = \"texto\";\n");
  assert.equal(bad.status, 0, bad.stderr);
  const badFiles = JSON.parse(bad.stdout) as { file: string; diagnostics: { code: string; message: string }[] }[];
  const badEntry = badFiles.find((f) => f.file.endsWith("sin-guardar.ts"));
  assert.ok(badEntry && badEntry.diagnostics.length > 0, bad.stdout);
  assert.equal(badEntry.diagnostics[0].code, "E3001");

  // Un fichero sin guardar puede importar módulos ya guardados en la misma carpeta.
  writeFileSync(join(directory, "helper.ts"), "export const valor: number = 7;\n");
  const withImport = run(["--check", "--format", "json", "--stdin-file", unsaved, unsaved], 'import { valor } from "./helper";\nprint(valor);\n');
  assert.equal(withImport.status, 0, withImport.stderr);
  const impFiles = JSON.parse(withImport.stdout) as { file: string; diagnostics: unknown[] }[];
  assert.deepEqual(impFiles.find((f) => f.file.endsWith("nuevo.ts"))?.diagnostics, []);
});

test("driver: compilación y ejecución de #490, #492, #498 y #500", () => {
  // #492: identificadores Unicode compilan a C++ válido y ejecutan.
  const unicodeFile = join(directory, "unicode.ts");
  writeFileSync(unicodeFile, "interface Año { número: number; }\nconst año: Año = { número: 2026 };\nfunction siguiente(x: Año): number { return x.número + 1; }\nprint(siguiente(año));\n");
  const unicodeRun = run(["run", unicodeFile, "--no-progress"]);
  assert.equal(unicodeRun.status, 0, unicodeRun.stderr);
  assert.equal(unicodeRun.stdout, "2027\n");

  // #498: desestructurar campo ausente con valor por defecto.
  const destructFile = join(directory, "destruct.ts");
  writeFileSync(destructFile, "const { a, b = 2 } = { a: 1 };\nconsole.log(a, b);\n");
  const destructRun = run(["run", destructFile, "--no-progress"]);
  assert.equal(destructRun.status, 0, destructRun.stderr);
  assert.equal(destructRun.stdout, "1 2\n");

  // #500: comptime decodifica escapes en template literals.
  const comptimeFile = join(directory, "comptime-esc.ts");
  writeFileSync(comptimeFile, "const s = comptime((): string => { return `a\\x1b[0m`; });\nprint(s);\n");
  const comptimeRun = run(["run", comptimeFile, "--no-progress"]);
  assert.equal(comptimeRun.status, 0, comptimeRun.stderr);
  assert.equal(comptimeRun.stdout, "a\x1b[0m\n");

  // #490: operador no definido en clase muestra el nombre de la clase y el operador.
  writeFileSync(join(directory, "v.ts"), 'export class V { x: number; constructor(x: number) { this.x = x; } "+"(o: constRef<V>): V { return new V(this.x + o.x); } }\n');
  const opFile = join(directory, "a.ts");
  writeFileSync(opFile, 'import { V } from "./v";\nconst a: V = new V(1);\nconst c: V = a - a;\n');
  const opCheck = run(["--check", "--no-progress", opFile]);
  assert.notEqual(opCheck.status, 0);
  assert.match(opCheck.stderr, /La clase 'V' no define el operador '-'/);
  assert.doesNotMatch(opCheck.stderr, /#\d+/);
});
