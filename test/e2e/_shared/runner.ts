// E2E: programas completos construidos con el compilador nativo.
//
//   test/e2e/<bucket>/<nombre>/
//     source.ts
//     expected.txt          stdout esperado
//     expected.error.json   (en su lugar) el programa no debe compilar
//     expected.exit.txt     código de salida esperado (opcional)
//
// E2E_BUCKET=<bucket> corre solo uno; SKIP_NETWORK=1 no ejecuta networking.
import { test } from "node:test";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { buildNativeCompiler } from "../../../compiler/build/native-compiler.ts";
import { ROOT, buildProgram, runPool, runProcess } from "../../etsc.ts";

const e2e = join(ROOT, "test/e2e");
const scratch = join(ROOT, "test/scratch/e2e");
const concurrency = Number(process.env.TEST_CONCURRENCY) || Math.min(4, cpus().length);
const skipNetwork = process.env.SKIP_NETWORK === "1";
const drogon = existsSync("/usr/include/drogon/drogon.h");
const buckets = process.env.E2E_BUCKET ? [process.env.E2E_BUCKET] : readdirSync(e2e).filter(name => name !== "_shared").sort();

// Devuelve "" si el programa hace lo esperado, o el error.
async function processE2E(bucket: string, name: string): Promise<string> {
  const directory = join(e2e, bucket, name), work = join(scratch, bucket, name);
  mkdirSync(work, { recursive: true });
  const binary = join(work, "program");
  const built = await buildProgram(join(directory, "source.ts"), binary + ".cpp", binary, work);
  if (existsSync(join(directory, "expected.error.json"))) return built.code === 0 ? "debía fallar al compilar" : "";
  if (built.code !== 0) return `no compila (${built.code}):\n${built.stdout}${built.stderr}`;
  const run = await runProcess(binary, [], work, 15000);
  if (run.killed) return `no terminó en 15 s:\n${run.stdout}`;
  const expected = readFileSync(join(directory, "expected.txt"), "utf8");
  if (run.stdout !== expected) return `stdout distinto\n--- esperado\n${expected}\n--- obtenido\n${run.stdout}\n${run.stderr}`;
  const exit = join(directory, "expected.exit.txt");
  if (existsSync(exit) && Number(readFileSync(exit, "utf8").trim()) !== run.code) return `código de salida ${run.code}`;
  return "";
}

rmSync(scratch, { recursive: true, force: true });
// El compilador de este checkout, no la semilla (que puede ir por detrás).
process.env.ESTATIC_NATIVE_COMPILER = await buildNativeCompiler();
for (const bucket of buckets) {
  test(`e2e/${bucket}`, async t => {
    if (bucket === "http-server-drogon" && !drogon) { t.skip("libdrogon-dev no instalado"); return; }
    if (bucket === "networking" && skipNetwork) { t.skip("SKIP_NETWORK=1"); return; }
    const names = readdirSync(join(e2e, bucket)).filter(name => existsSync(join(e2e, bucket, name, "source.ts"))).sort();
    const errors = await runPool(names, concurrency, name => processE2E(bucket, name));
    for (const [index, name] of names.entries()) await t.test(name, () => { if (errors[index] !== "") throw new Error(errors[index]); });
  });
}
