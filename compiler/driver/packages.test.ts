import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-paquetes-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
function run(cwd: string, command: string, args: string[]): string {
  const r = spawnSync(command, args, { cwd, encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return r.stdout;
}

test("etsc install apunta las librerías del proyecto con rutas relativas", () => {
  const library = join(directory, "saluda"); let project = join(directory, "proyecto");
  mkdirSync(library); mkdirSync(project);
  writeFileSync(join(library, "hola.ts"), 'export function hola(): string { return "hola"; }\n');
  writeFileSync(join(library, "estatic.config.json"), '{ "name": "saluda" }\n');
  for (const args of [["init", "-q", "-b", "main"], ["add", "-A"], ["-c", "user.name=x", "-c", "user.email=x@x", "commit", "-qm", "x"]]) run(library, "git", args);
  writeFileSync(join(project, "estatic.config.json"), '{ "entry": "main.ts", "output": { "binary": "app" } }\n');
  writeFileSync(join(project, "main.ts"), 'import { hola } from "saluda/hola";\nprint(hola());\n');
  run(project, etsc, ["install", "file://" + library, "main"]);
  const alias = (): string => JSON.parse(readFileSync(join(project, "estatic.config.json"), "utf8")).aliases.saluda;
  assert.equal(alias(), "./.build/deps/saluda@main");
  // El proyecto se puede mover, y descargar lo que falte tampoco escribe una ruta absoluta.
  renameSync(project, join(directory, "movido")); project = join(directory, "movido");
  run(project, etsc, ["build", "--no-progress"]);
  assert.equal(run(project, "./app", []), "hola\n");
  rmSync(join(project, ".build"), { recursive: true });
  run(project, etsc, ["install"]);
  assert.equal(alias(), "./.build/deps/saluda@main"); assert.ok(existsSync(join(project, ".build/deps/saluda@main/hola.ts")));
});

test("etsc install resuelve nombres cortos en el registro estatic-lib y cae a main si no hay etiquetas", () => {
  const registry = join(directory, "estatic-lib"); const lib = join(registry, "sqlite"); const project = join(directory, "app-reg");
  mkdirSync(lib, { recursive: true }); mkdirSync(project, { recursive: true });
  writeFileSync(join(lib, "db.ts"), 'export function ping(): string { return "pong"; }\n');
  writeFileSync(join(lib, "estatic.config.json"), '{ "name": "sqlite" }\n');
  for (const args of [["init", "-q", "-b", "main"], ["add", "-A"], ["-c", "user.name=x", "-c", "user.email=x@x", "commit", "-qm", "init"]]) run(lib, "git", args);
  writeFileSync(join(project, "estatic.config.json"), '{ "entry": "main.ts", "output": { "binary": "app" } }\n');
  writeFileSync(join(project, "main.ts"), 'import { ping } from "sqlite/db";\nprint(ping());\n');
  const installed = spawnSync(etsc, ["install", "sqlite"], { cwd: project, encoding: "utf8", timeout: 300000, env: { ...process.env, ESTC_ROOT: root, ESTC_LIB_REGISTRY: "file://" + registry } });
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  const cfg = JSON.parse(readFileSync(join(project, "estatic.config.json"), "utf8"));
  assert.equal(cfg.aliases.sqlite, "./.build/deps/sqlite@main");
  assert.equal(cfg.dependencies.sqlite.url, "file://" + lib);
  assert.equal(cfg.dependencies.sqlite.version, "main");
  run(project, etsc, ["build", "--no-progress"]);
  assert.equal(run(project, "./app", []), "pong\n");
});

