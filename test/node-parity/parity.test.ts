import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { root } from "../../compiler/modules/build.ts";
import { buildNativeCompiler } from "../../compiler/build/native-compiler.ts";

// Paridad con Node (#510): el mismo fichero, compilado con etsc y ejecutado por Node, debe
// dar la misma salida y el mismo código. programs/ tiene que coincidir. known/ son
// diferencias ya conocidas, con su motivo aquí: si una deja de diferir, el test falla
// para que se pase a programs/.
const known: Record<string, string> = {
  "accessors": "los getters y setters con la sintaxis de TypeScript no se admiten",
  "array-constructor": "new Array<T>(n) no se admite",
  "async-top-level": "una llamada async en el nivel superior se completa antes de seguir con la línea siguiente",
  "closure-counter": "por diseño (E4210): una closure que sobrevive a su función no puede modificar sus variables locales",
  "do-while": "do…while no se admite",
  "promise-resolve-void": "Promise.resolve() necesita un argumento",
  "promise-then": "las promesas no tienen .then",
  "spread-set": "[...set] no se admite",
};
const here = fileURLToPath(new URL(".", import.meta.url)); const directory = mkdtempSync(join(tmpdir(), "ets-parity-"));
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
type Run = { output: string; status: number | null };
function node(file: string): Run {
  const run = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", "--import", join(here, "estatic-hooks.mjs"), file], { encoding: "utf8", timeout: 60000 });
  return { output: run.stdout, status: run.status };
}
function estatic(file: string): Run {
  const binary = join(directory, basename(file, ".ts"));
  const built = spawnSync(etsc, [file, "--build", "--no-progress", "-o", binary + ".cpp", "--binary", binary], { encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root } });
  if (built.status !== 0) return { output: "no compila:\n" + built.stdout + built.stderr, status: built.status };
  const run = spawnSync(binary, [], { encoding: "utf8", timeout: 60000 }); return { output: run.stdout, status: run.status };
}
const files = (folder: string) => readdirSync(join(here, folder)).filter((name) => name.endsWith(".ts")).sort();
for (const name of files("programs")) test(`paridad con Node: ${name}`, () => {
  const expected = node(join(here, "programs", name)); assert.equal(expected.status, 0, expected.output); assert.deepEqual(estatic(join(here, "programs", name)), expected);
});
for (const name of files("known")) test(`diferencia conocida con Node: ${name}`, () => {
  const reason = known[basename(name, ".ts")]; assert.ok(reason, `falta el motivo de ${name}`);
  const expected = node(join(here, "known", name)); assert.equal(expected.status, 0, expected.output);
  assert.notDeepEqual(estatic(join(here, "known", name)), expected, `${reason}: ya no difiere; pásalo a programs/`);
});
