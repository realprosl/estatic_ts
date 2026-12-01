// Ejemplos: cada examples/*.ts se construye con el compilador nativo y se
// ejecuta; debe terminar con código 0 (o seguir vivo a los 3 s: un servidor).
//
// test/skip-network.json:
//   skip         solo se construyen (escriben en rutas del usuario o abren puertos)
//   unsupported  lo que el compilador nativo aún no admite, con el motivo. La
//                prueba exige que sigan fallando: al arreglarlo, quítalo de ahí.
import { test } from "node:test";
import { readFileSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { buildNativeCompiler } from "../compiler/build/native-compiler.ts";
import { ROOT, buildProgram, runPool, runProcess } from "./etsc.ts";

const scratch = join(ROOT, "test/scratch/examples");
const settings = JSON.parse(readFileSync(join(ROOT, "test/skip-network.json"), "utf8")) as { skip: string[]; unsupported: Record<string, string> };
const compileOnly = new Set(settings.skip);
const examples = readdirSync(join(ROOT, "examples")).filter(name => name.endsWith(".ts")).map(name => name.slice(0, -3)).sort();
const concurrency = Number(process.env.TEST_CONCURRENCY) || Math.max(1, Math.min(4, cpus().length - 1));

interface Outcome { name: string; error: string; note: string }
async function processExample(name: string): Promise<Outcome> {
  const directory = join(scratch, name);
  mkdirSync(directory, { recursive: true });
  const binary = join(directory, name);
  const reason = settings.unsupported[name];
  const built = await buildProgram(join(ROOT, "examples", name + ".ts"), binary + ".cpp", binary, directory);
  if (reason !== undefined) return { name, note: `no admitido: ${reason}`, error: built.code === 0 ? "ya compila: quítalo de unsupported en test/skip-network.json" : "" };
  if (built.code !== 0) return { name, note: "", error: `no compila (${built.code}):\n${built.stdout}${built.stderr}` };
  if (compileOnly.has(name)) return { name, note: "solo se construye", error: "" };
  const run = await runProcess(binary, [], scratch, 3000);
  return { name, note: run.killed ? "detenido a los 3 s" : "", error: run.killed || run.code === 0 ? "" : `terminó con ${run.code}:\n${run.stdout}${run.stderr}` };
}

test("examples", async t => {
  // El compilador de este checkout, no la semilla (que puede ir por detrás).
  process.env.ESTATIC_NATIVE_COMPILER = await buildNativeCompiler();
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(scratch, { recursive: true });
  for (const outcome of await runPool(examples, concurrency, processExample)) {
    await t.test(outcome.name, sub => {
      if (outcome.note !== "") sub.diagnostic(outcome.note);
      if (outcome.error !== "") throw new Error(outcome.error);
    });
  }
});
