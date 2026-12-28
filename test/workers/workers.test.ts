// estatic:worker_threads (#445): programas completos, con sus hilos, y los errores de compilación.
// El motor por separado se prueba en test/runtime/workers.test.ts.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../../compiler/modules/build.ts";
import { buildNativeCompiler } from "../../compiler/build/native-compiler.ts";

const programs = join(import.meta.dirname, "programs"); const directory = mkdtempSync(join(tmpdir(), "ets-workers-"));
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
const compile = (args: string[]) => spawnSync(etsc, args, { encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root } });
function run(name: string, flags: string[] = []): { output: string; status: number | null; error: string } {
  const binary = join(directory, name + flags.join("").replace(/[^a-z]/g, ""));
  const built = compile([join(programs, name + ".ts"), "--build", "--no-progress", ...flags, "-o", binary + ".cpp", "--binary", binary]);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const result = spawnSync(binary, [], { encoding: "utf8", timeout: 60000 }); return { output: result.stdout, status: result.status, error: result.stderr };
}
const expected: Record<string, string> = {
  "sum": "online\n499999500000\nfin 0\n",
  "objects": "online\n1 2 2 true true\n2 0 -1 true true\n3 1 -1 true true\nexit 0\n",
  "terminate": "primero 1\nexit 1\nterminado 1\ntimer\n",
  "await": "recibe 0\nrecibe 1\nrecibe 2\nrecibe 3\nexit 0\n",
  "exitcode": "exit 3\n",
  "fail": "error: no hay datos\nexit 1\n",
  "unref": "fin del principal\n",
};
for (const [name, output] of Object.entries(expected)) test(`worker_threads: ${name}`, () => {
  const result = run(name); assert.equal(result.status, 0, result.error); assert.equal(result.output, output);
});
// Con excepciones, salir deshace la pila: ni catch ni finally la paran, y no se pierde memoria.
for (const flags of [[], ["--release", "--tree"], ["--cxx-flag", "-fsanitize=address", "--link-flag", "-fsanitize=address"]]) test(`worker_threads: exitProcess con --exceptions ${flags.join(" ")}`, () => {
  const result = run("exits", ["--exceptions", ...flags]); assert.equal(result.status, 0, result.error); assert.equal(result.error, "");
  assert.equal(result.output, [1, 2, 3, 4, 5, 6, 7, 8].map((which) => `exit ${which} ${10 + which}\n`).join(""));
});
test("worker_threads: --tree conserva los puntos de entrada de los hilos", () => {
  const result = run("objects", ["--tree", "--release"]); assert.equal(result.status, 0, result.error); assert.equal(result.output, expected["objects"]);
});
// exitcode y fail cortan el hilo a mitad, como process.exit: lo que había en la pila no se libera.
for (const sanitizer of ["thread", "address"]) for (const name of ["objects", "terminate", "await"]) test(`worker_threads: ${name} con -fsanitize=${sanitizer}`, () => {
  const flag = `-fsanitize=${sanitizer}`;
  const result = run(name, ["--cxx-flag", flag, "--link-flag", flag]);
  assert.equal(result.status, 0, result.error); assert.equal(result.error, ""); assert.equal(result.output, expected[name]);
});

const worker = `import { parentPort, workerData } from "estatic:worker_threads";
const limit: number = workerData as number;
parentPort?.postMessage("texto");
parentPort?.on("message", (m: { id: number }): void => { console.log(m.id, limit); });
`;
const broken: [string, string, RegExp][] = [
  ["el tipo que espera el programa no es el que envía el worker", `const w = new Worker("./w.ts", { workerData: 1 });\nw.on("message", (n: number): void => { console.log(n); });`, /E2112: el mensaje que envía el worker es 'string' y aquí se espera 'number'[\s\S]*main\.ts:3/],
  ["el tipo que espera el worker no es el que envía el programa", `const w = new Worker("./w.ts", { workerData: 1 });\nw.postMessage("hola");`, /E2112: el mensaje que envía el programa es 'string'[\s\S]*w\.ts:4/],
  ["workerData de otro tipo", `const w = new Worker("./w.ts", { workerData: "uno" });`, /E2112: workerData es 'string' y aquí se espera 'number'/],
  ["ruta calculada al ejecutar", `const p: string = "./w" + ".ts";\nconst w = new Worker(p);`, /E2110.*la ruta de un Worker tiene que conocerse al compilar/],
  ["fichero que no existe", `const w = new Worker("./nada.ts");`, /E2110.*No se encuentra el worker '\.\/nada\.ts'/],
  ["eval", `const w = new Worker("./w.ts", { eval: true });`, /E2111.*no admite eval/],
  ["resourceLimits no admitido", `const w = new Worker("./w.ts", { workerData: 1, resourceLimits: { maxOldGenerationSizeMb: 5 } });`, /E2111.*solo se admite stackSizeMb/],
  ["opción desconocida", `const w = new Worker("./w.ts", { workerData: 1, argv: 2 });`, /E2111.*'argv'/],
  ["función como dato", `const w = new Worker("./w.ts", { workerData: (): number => 3 });`, /E2113.*no se puede pasar a otro hilo una función/],
];
for (const [name, body, message] of broken) test(`worker_threads, error: ${name}`, () => {
  writeFileSync(join(directory, "w.ts"), worker); const entry = join(directory, "main.ts");
  writeFileSync(entry, `import { Worker } from "estatic:worker_threads";\n${body}\n`);
  const checked = compile(["--check", entry]); assert.notEqual(checked.status, 0); assert.match((checked.stdout + checked.stderr).replace(/\]: /g, ": "), message);
});
