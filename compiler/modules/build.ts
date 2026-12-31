// Build/I/O adapter only: the resulting binary opens and analyzes the project.
//
// El frontend se construye con el compilador nativo (la semilla), el unico
// que resuelve los imports `estatic:*`. ESTATIC_SEED dice donde esta.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// La semilla: el compilador nativo que construye el frontend.
function seedCompiler(): string {
  const seed = process.env.ESTATIC_SEED ?? "";
  if (seed != "") {
    if (!existsSync(seed)) throw new Error("ESTATIC_SEED no existe: " + seed);
    return seed;
  }
  const plat = process.platform === "darwin" ? "darwin" : "linux";
  const arch = process.arch === "arm64" ? "arm64" : "x86_64";
  const candidate = join(root, "native-cpp", "prebuilt", `${plat}-${arch}`, "etsc");
  if (existsSync(candidate)) return candidate;
  const compilerCandidate = join(root, "native-cpp", "prebuilt", `${plat}-${arch}`, "compiler", "etsc");
  if (existsSync(compilerCandidate)) return compilerCandidate;
  return "";
}

// Construye el frontend con el compilador nativo: el analiza y emite el IR,
// y el mismo lo convierte en C++ y lo construye (el camino de produccion).
function buildWithSeed(directory: string, entry: string, unity: boolean, optimization: string, identity: string, detail: (text: string) => void): string {
  const seed = seedCompiler();
  const ir = join(directory, "frontend.ir.json");
  const binary = join(directory, "modules-demo");
  detail(`Frontend · analizar con el compilador nativo: ${entry}`);
  execFileSync(seed, [join(root, entry), "--check", "--emit-ir", ir, "--no-progress"],
    { cwd: root, encoding: "utf8", timeout: 3600000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ESTC_ROOT: root } });
  detail(`Frontend · emitir C++ y construir con el compilador nativo`);
  const args = ["--from-ir", ir, "-o", join(directory, "app.cpp"), "--binary", binary, "--build", "--no-progress"];
  if (unity) args.push("--unity");
  args.push("--cxx-flag", optimization);
  // La identidad del frontend: sin ella `syntaxIdentity()` (runtime/ets_runtime
  // via compiler/modules/platform.hpp) devuelve un nonce por proceso y la cache
  // de sintaxis no acierta nunca entre ejecuciones.
  args.push("--cxx-flag", `-DESTATIC_FRONTEND_ID="${identity}"`);
  execFileSync(seed, args,
    { cwd: root, encoding: "utf8", timeout: 3600000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ESTC_ROOT: root } });
  return binary;
}

export async function buildLoader(directory: string, entry = "compiler/modules/demo.ts", unity = false, optimization: "-O0" | "-O2" = "-O0", detail: (text:string)=>void = ()=>{}): Promise<string> {
  mkdirSync(directory, { recursive: true });
  // Bind persisted syntax to all sources used by this build.
  const hash = createHash("sha256");
  const sources = ["package.json", ...["runtime", "compiler"].flatMap(folder =>
    readdirSync(join(root, folder), { recursive: true }).map(String)
      .filter(file => /\.(ts|ets|hpp)$/.test(file) && !/\.test\.ts$/.test(file))
      .map(file => `${folder}/${file}`))].sort();
  for (const file of sources) hash.update(file).update("\0").update(readFileSync(join(root, file))).update("\0");
  const identity = hash.digest("hex");
  if (seedCompiler() == "") throw new Error("ESTATIC_SEED no está definido: construye la semilla con `bash native-cpp/build-all.sh --out build/seed` y exporta ESTATIC_SEED=build/seed/etsc");
  return buildWithSeed(directory, entry, unity, optimization, identity, detail);
}
