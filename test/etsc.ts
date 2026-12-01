// Lanzador común de las pruebas: el compilador nativo y los binarios que produce.
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** El compilador: ESTATIC_NATIVE_COMPILER, o la semilla (ESTATIC_SEED). */
export function etscPath(): string {
  const path = process.env.ESTATIC_NATIVE_COMPILER ?? process.env.ESTATIC_SEED ?? "";
  if (path === "" || !existsSync(path)) throw new Error("ESTATIC_SEED no está definido o no existe: construye la semilla con `bash native-cpp/build-all.sh --out build/seed` y exporta ESTATIC_SEED=build/seed/etsc");
  return resolve(path);
}

export interface ProcessResult { code: number; stdout: string; stderr: string; killed: boolean }

/** Ejecuta un proceso; si pasa de `timeoutMs` lo mata y marca `killed`. */
export function runProcess(command: string, args: string[], cwd: string, timeoutMs?: number): Promise<ProcessResult> {
  return new Promise(done => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ESTC_ROOT: ROOT }, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "", killed = false;
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => { killed = true; child.kill("SIGKILL"); }, timeoutMs);
    child.once("error", error => { clearTimeout(timer); done({ code: -1, stdout, stderr: stderr + error.message, killed }); });
    // `close` y no `exit`: espera a que stdout y stderr estén cerrados.
    child.once("close", code => { clearTimeout(timer); done({ code: code ?? -1, stdout, stderr, killed }); });
  });
}

/** etsc <fuente> -o <cpp> --binary <bin> --build. */
export function buildProgram(source: string, cpp: string, binary: string, cwd: string): Promise<ProcessResult> {
  return runProcess(etscPath(), [source, "-o", cpp, "--binary", binary, "--build", "--no-progress"], cwd, 300000);
}

/** Aplica `worker` a todos los elementos con como mucho `limit` a la vez. */
export async function runPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) { const index = cursor++; results[index] = await worker(items[index]!); }
  }));
  return results;
}
