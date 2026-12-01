// etsc watch: reconstruir (y relanzar) cuando cambia una fuente.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { buildNativeCompiler } from "../build/native-compiler.ts";
import { root } from "../root.ts";

let compiler = "";
const directory = realpathSync(mkdtempSync(join(tmpdir(), "etsc-watch-")));
const running = new Set<ChildProcess>();
before(async () => { compiler = await buildNativeCompiler(); });
after(() => { for (const child of running) stop(child); rmSync(directory, { recursive: true, force: true }); });
const env = { ...process.env, ESTC_ROOT: root };

// En su propio grupo: al pararlo se paran también el compilador y el programa.
function stop(child: ChildProcess): void { running.delete(child); try { process.kill(-child.pid!, "SIGKILL"); } catch { /* ya terminó */ } }
function watch(project: string, args: string[]) {
  const child = spawn(compiler, ["watch", ...args], { cwd: project, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  running.add(child);
  let output = "";
  child.stdout!.setEncoding("utf8").on("data", chunk => { output += chunk; });
  child.stderr!.setEncoding("utf8").on("data", chunk => { output += chunk; });
  const wait = async (pattern: RegExp, from = 0): Promise<number> => {
    for (const started = Date.now(); Date.now() - started < 120000; await new Promise(done => setTimeout(done, 50))) {
      const match = pattern.exec(output.slice(from));
      if (match) return from + match.index + match[0].length;
      if (child.exitCode !== null) break;
    }
    throw new Error(`no apareció ${pattern}:\n${output.slice(from)}`);
  };
  return { child, wait, output: () => output };
}
function project(name: string, files: Record<string, string>): string {
  const path = join(directory, name); mkdirSync(path, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(path, file), text);
  return path;
}

test("etsc watch run: relanza al cambiar un módulo importado, tras un error y al crear el que falta", async () => {
  const path = project("run", {
    "main.ts": 'import { greet } from "./lib";\nimport { argument } from "estatic:process/args";\nprint(greet(argument(1)));\n',
    "lib.ts": 'export function greet(name: string): string { return "uno " + name; }\n',
  });
  const w = watch(path, ["run", "main.ts", "--no-progress", "--", "ana"]);
  let at = await w.wait(/uno ana/); at = await w.wait(/el programa terminó con 0/, at);
  writeFileSync(join(path, "lib.ts"), 'export function greet(name: string): string { return "dos " + name; }\n');
  at = await w.wait(/dos ana/, at);
  writeFileSync(join(path, "lib.ts"), 'export function greet(name: string): string { return 7; }\n');
  at = await w.wait(/error\[E3001\]/, at); at = await w.wait(/hay errores/, at);
  writeFileSync(join(path, "lib.ts"), 'import { word } from "./nuevo";\nexport function greet(name: string): string { return word + name; }\n');
  at = await w.wait(/hay errores/, at);
  writeFileSync(join(path, "nuevo.ts"), 'export const word: string = "tres ";\n');
  await w.wait(/tres ana/, at);
  stop(w.child);
});
test("etsc watch run: detiene el programa en marcha antes de relanzarlo", async () => {
  const path = project("server", { "main.ts": 'setInterval((): void => { print("vivo-1"); }, 20);\n' });
  const w = watch(path, ["run", "main.ts", "--no-progress"]);
  let at = await w.wait(/vivo-1\n/);
  writeFileSync(join(path, "main.ts"), 'setInterval((): void => { print("vivo-2"); }, 20);\n');
  at = await w.wait(/vivo-2\n/, at);
  await new Promise(done => setTimeout(done, 300));
  assert.doesNotMatch(w.output().slice(at), /vivo-1/);
  stop(w.child);
});
test("etsc watch: con la configuración del proyecto, también si nada cambió desde la última construcción", async () => {
  const path = project("config", {
    "main.ts": 'print("a");\n',
    "estatic.config.json": JSON.stringify({ entry: "main.ts", output: { cpp: "out/app.cpp", binary: "out/app" }, incremental: { enabled: true, cacheDirectory: "out/cache" } }),
  });
  const built = spawnSync(compiler, ["build", "--no-progress"], { cwd: path, env, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr);
  const w = watch(path, ["--no-progress"]);
  let at = await w.wait(/vigilando \d+ ficheros/);
  writeFileSync(join(path, "main.ts"), 'print("b");\n');
  at = await w.wait(/vigilando \d+ ficheros/, at);
  assert.equal(spawnSync(join(path, "out/app"), { encoding: "utf8" }).stdout, "b\n");
  writeFileSync(join(path, "estatic.config.json"), JSON.stringify({ entry: "main.ts", output: { cpp: "out/app.cpp", binary: "out/otro" } }));
  await w.wait(/vigilando \d+ ficheros/, at);
  assert.equal(spawnSync(join(path, "out/otro"), { encoding: "utf8" }).stdout, "b\n");
  stop(w.child);
});
test("etsc watch: errores de uso", () => {
  for (const args of [["--check"], ["main.ts", "--", "x"], ["main.ts", "--no-existe"]]) {
    const p = spawnSync(compiler, ["watch", ...args], { cwd: directory, env, encoding: "utf8", timeout: 20000 });
    assert.equal(p.status, 2, args.join(" ") + p.stderr);
  }
});
