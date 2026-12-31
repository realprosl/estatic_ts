// Código nativo de las librerías (#215, tandas 2 y 3).
//
// Una librería declara en su estatic.config.json:
//
//   "native": {
//     "sources": ["native/*.c", "native/*.cpp"],   // se compilan a un .a
//     "includeDirs": ["native/include"],           // -I al compilar el programa
//     "cflags": ["-O2"], "cxxflags": ["-std=c++20"],
//     "pkgConfig": ["sqlite3"],                    // pkg-config --cflags / --libs
//     "linkLibraries": ["m"],                      // -lm
//     "build": { "command": "make libfoo.a", "outputs": ["libfoo.a"] }
//   }
//
// El .a se compila una vez: vive en <librería>/.estatic-build/<hash>/, con
// hash(fuentes + flags + compilador). Una versión publicada no cambia, así que
// el siguiente build lo reutiliza. Lo mismo con `build`: solo se ejecuta si
// falta alguno de sus `outputs`.
//
// Orden de enlazado: objetos del programa → .a de las librerías → -l del sistema.
import { jsonObjectGet, jsonAsString, jsonIsObject } from "estatic:json";
import { normalizePath } from "estatic:path";
import { exists, readText, files, directories, rename, remove, objectKeys, environment, hostError, contentHash } from "../platform/index";
import { parseConfig, configStrings } from "./config";
import { run } from "./update";
import { dependencyTarget } from "./packages";

export class NativeBuild {
  includeFlags: string[]; archives: string[]; linkFlags: string[]; failed: boolean;
  constructor() { this.includeFlags = []; this.archives = []; this.linkFlags = []; this.failed = false; }
}

function joinPath(base: string, path: string): string { return normalizePath(path.startsWith("/") ? path : base + "/" + path); }

// "native/*.c" → los .c de native/ (ordenados); una ruta sin * → esa ruta.
export function expandSources(base: string, pattern: string): string[] {
  let result: string[] = [];
  const star: number = pattern.indexOf("*");
  if (star < 0) { result.push(joinPath(base, pattern)); return result; }
  const slash: number = pattern.lastIndexOf("/");
  const directory: string = slash < 0 ? base : joinPath(base, pattern.slice(0, slash));
  const mask: string = slash < 0 ? pattern : pattern.slice(slash + 1, pattern.length);
  const prefix: string = mask.slice(0, mask.indexOf("*"));
  const suffix: string = mask.slice(mask.indexOf("*") + 1, mask.length);
  let names: string[] = [];
  for (const name of files(directory)) if (name.startsWith(prefix) && name.endsWith(suffix) && name.length >= prefix.length + suffix.length) names.push(name);
  names.sort();
  for (const name of names) result.push(directory + "/" + name);
  return result;
}

function words(text: string): string[] {
  let result: string[] = [];
  for (const part of text.replaceAll("\n", " ").replaceAll("\t", " ").split(" ")) if (part != "") result.push(part);
  return result;
}

function pkgConfig(packages: string[], option: string, work: string): string[] {
  let command: string[] = ["pkg-config", option];
  for (const name of packages) command.push(name);
  const output: string = work + "/pkg-config.out";
  if (run(command, output, work + "/pkg-config.err") != 0) { printError("pkg-config " + option + " " + packages.join(" ") + " falló:\n" + readText(work + "/pkg-config.err").trim()); return ["!"]; }
  return words(readText(output));
}

// Compila las fuentes de una librería a <dir>/lib<nombre>.a, o reutiliza el que ya exista.
function archive(name: string, target: string, sources: string[], cflags: string[], cxxflags: string[], includes: string[], includeDirs: string[], cc: string, cxx: string): string {
  let identity: string = "estatic-native-1\n" + name + "\n" + cc + "\n" + cxx + "\n" + cflags.join(" ") + "\n" + cxxflags.join(" ") + "\n" + includes.join(" ") + "\n";
  for (const source of sources) identity = identity + source + "\n" + contentHash(readText(source)) + "\n";
  for (const dir of includeDirs) {
    let headers: string[] = [];
    for (const file of files(dir)) if (file.endsWith(".h") || file.endsWith(".hpp") || file.endsWith(".hh") || file.endsWith(".hxx") || file.endsWith(".inl")) headers.push(file);
    headers.sort();
    for (const h of headers) { const full: string = dir + "/" + h; identity = identity + full + "\n" + contentHash(readText(full)) + "\n"; }
  }
  const directory: string = target + "/.estatic-build/" + contentHash(identity).slice(0, 16);
  const result: string = directory + "/lib" + name + ".a";
  if (exists(result)) return result;
  if (!directories(directory)) { printError(hostError()); return ""; }
  let objects: string[] = [];
  for (let k: number = 0; k < sources.length; k = k + 1) {
    const source: string = sources[k]; const object: string = directory + "/" + numberToString(k) + ".o";
    const c: boolean = source.endsWith(".c");
    let command: string[] = [c ? cc : cxx];
    for (const flag of (c ? cflags : cxxflags)) command.push(flag);
    for (const flag of includes) command.push(flag);
    command.push("-c"); command.push(source); command.push("-o"); command.push(object);
    if (run(command, "", directory + "/build.err") != 0) { printError("No se pudo compilar " + source + " (" + name + "):\n" + readText(directory + "/build.err").trim()); return ""; }
    objects.push(object);
  }
  const partial: string = result + ".tmp";
  let command: string[] = ["ar", "rcs", partial];
  for (const object of objects) command.push(object);
  if (run(command, "", directory + "/ar.err") != 0 || !rename(partial, result)) { printError("No se pudo crear " + result + ":\n" + readText(directory + "/ar.err").trim()); return ""; }
  for (const object of objects) remove(object);
  return result;
}

function safeNativeFlag(flag: string): boolean {
  if (flag == "") return false;
  if (flag.startsWith("@") || flag.startsWith("-fplugin") || flag.startsWith("-specs=") || flag.startsWith("-wrapper") || flag.startsWith("-B") || flag.startsWith("--sysroot")) return false;
  return true;
}

function confinedTo(root: string, path: string): boolean {
  const normRoot: string = normalizePath(root);
  const normPath: string = normalizePath(path);
  return normPath == normRoot || normPath.startsWith(normRoot + "/");
}

// Prepara el código nativo de una librería (carpeta target con su estatic.config.json).
// Devuelve false (tras informar) si algo falla.
export function nativeLibrary(name: string, target: string, cc: string, cxx: string, result: ref<NativeBuild>, trusted: boolean = false): boolean {
  const library: JsonValue = parseConfig(readText(target + "/estatic.config.json"));
  const native: JsonValue = jsonObjectGet(library, "native");
  if (!jsonIsObject(native)) return true;
  let includeDirs: string[] = [];
  let includes: string[] = [];
  for (const dir of configStrings(jsonObjectGet(native, "includeDirs"))) {
    const full: string = joinPath(target, dir);
    if (!trusted && !confinedTo(target, full)) { printError("includeDir fuera de la dependencia '" + name + "': " + dir); return false; }
    includeDirs.push(full);
    includes.push("-I" + full);
  }
  const packages: string[] = configStrings(jsonObjectGet(native, "pkgConfig"));
  let packageLibs: string[] = [];
  if (packages.length > 0) {
    if (!directories(target + "/.estatic-build")) { printError(hostError()); return false; }
    const packageFlags: string[] = pkgConfig(packages, "--cflags", target + "/.estatic-build");
    packageLibs = pkgConfig(packages, "--libs", target + "/.estatic-build");
    if (packageFlags.includes("!") || packageLibs.includes("!")) return false;
    for (const flag of packageFlags) includes.push(flag);
  }
  for (const flag of includes) if (!result.includeFlags.includes(flag)) result.includeFlags.push(flag);
  let sources: string[] = [];
  for (const pattern of configStrings(jsonObjectGet(native, "sources"))) for (const source of expandSources(target, pattern)) {
    if (!trusted && !confinedTo(target, source)) { printError("Fuente nativa fuera de la dependencia '" + name + "': " + source); return false; }
    if (!exists(source)) { printError("Fuente nativa inexistente en " + name + ": " + source); return false; }
    if (!sources.includes(source)) sources.push(source);
  }
  const cflags: string[] = configStrings(jsonObjectGet(native, "cflags"));
  const cxxflags: string[] = configStrings(jsonObjectGet(native, "cxxflags"));
  if (!trusted) {
    for (const flag of cflags) if (!safeNativeFlag(flag)) { printError("Flag C no permitido en dependencia '" + name + "': " + flag); return false; }
    for (const flag of cxxflags) if (!safeNativeFlag(flag)) { printError("Flag C++ no permitido en dependencia '" + name + "': " + flag); return false; }
  }
  if (sources.length > 0) {
    const built: string = archive(name, target, sources, cflags, cxxflags, includes, includeDirs, cc, cxx);
    if (built == "") return false;
    result.archives.push(built);
  }
  const build: JsonValue = jsonObjectGet(native, "build");
  if (jsonIsObject(build)) {
    const outputs: string[] = configStrings(jsonObjectGet(build, "outputs"));
    for (const output of outputs) {
      if (!confinedTo(target, joinPath(target, output))) { printError("Salida nativa fuera de la dependencia '" + name + "': " + output); return false; }
    }
    let missing: boolean = false;
    for (const output of outputs) if (!exists(joinPath(target, output))) missing = true;
    const command: string = jsonAsString(jsonObjectGet(build, "command"));
    if (missing && command != "") {
      if (!trusted && environment("ESTC_ALLOW_NATIVE_SCRIPTS") != "1") {
        printError("La dependencia '" + name + "' solicita ejecutar un comando de compilación nativo: " + command + "\nayuda: añade \"" + name + "\" a \"trustedNativeDependencies\" en estatic.config.json o ejecuta con ESTC_ALLOW_NATIVE_SCRIPTS=1");
        return false;
      }
      if (!directories(target + "/.estatic-build")) { printError(hostError()); return false; }
      if (run(["sh", "-c", "cd '" + target.replaceAll("'", "'\\''") + "' && " + command], "", target + "/.estatic-build/command.err") != 0) { printError("Falló el build nativo de " + name + " (" + command + "):\n" + readText(target + "/.estatic-build/command.err").trim()); return false; }
    }
    for (const output of outputs) {
      const path: string = joinPath(target, output);
      if (!exists(path)) { printError("El build nativo de " + name + " no creó " + output); return false; }
      result.archives.push(path);
    }
  }
  for (const flag of packageLibs) if (!result.linkFlags.includes(flag)) result.linkFlags.push(flag);
  for (const library of configStrings(jsonObjectGet(native, "linkLibraries"))) if (!result.linkFlags.includes("-l" + library)) result.linkFlags.push("-l" + library);
  return true;
}

function compilerC(): string { return environment("CC") != "" ? environment("CC") : "cc"; }

// Prepara el código nativo de las dependencias. Si algo falla, lo informa y marca failed.
export function nativeDependencies(config: JsonValue, base: string, cxx: string): NativeBuild {
  let result = new NativeBuild();
  const dependencies: JsonValue = jsonObjectGet(config, "dependencies");
  const trustedList: string[] = configStrings(jsonObjectGet(config, "trustedNativeDependencies"));
  for (const name of objectKeys(dependencies)) {
    const target: string = dependencyTarget(config, base, name);
    if (target == "" || !exists(target + "/estatic.config.json")) continue;
    const isTrusted: boolean = trustedList.includes(name);
    if (!nativeLibrary(name, target, compilerC(), cxx, result, isTrusted)) { result.failed = true; return result; }
  }
  return result;
}

// Bindings de la distribución (#215 tanda 4): runtime/bindings/<nombre>/ de los
// módulos que entran en el programa. install.sh deja sus .a hechos; si faltan
// (ESTC_ROOT de un clon), se compilan aquí una vez.
export function bindingName(root: string, file: string): string {
  const prefix: string = normalizePath(root + "/runtime/bindings") + "/";
  if (!file.startsWith(prefix)) return "";
  const rest: string = file.slice(prefix.length, file.length); const slash: number = rest.indexOf("/");
  return slash <= 0 ? "" : rest.slice(0, slash);
}
export function nativeBindings(root: string, moduleFiles: string[], cxx: string): NativeBuild {
  let result = new NativeBuild(); let seen: string[] = [];
  for (const file of moduleFiles) {
    const name: string = bindingName(root, normalizePath(file));
    if (name == "" || seen.includes(name)) continue; seen.push(name);
    const target: string = normalizePath(root + "/runtime/bindings/" + name);
    if (!exists(target + "/estatic.config.json")) continue;
    if (!nativeLibrary(name, target, compilerC(), cxx, result, true)) { result.failed = true; return result; }
  }
  return result;
}
// etsc --prepare-bindings: compila los .a de todas las bindings (lo usa install.sh).
// Una binding cuyos paquetes de sistema faltan (pkg-config) se omite: no es un
// error de la instalación y las demás se preparan igual.
function missingPackages(target: string): string[] {
  const native: JsonValue = jsonObjectGet(parseConfig(readText(target + "/estatic.config.json")), "native");
  let missing: string[] = [];
  for (const name of configStrings(jsonObjectGet(native, "pkgConfig"))) {
    if (!directories(target + "/.estatic-build")) { missing.push(name); continue; }
    const work: string = target + "/.estatic-build";
    if (run(["pkg-config", "--exists", name], work + "/pkg-config.out", work + "/pkg-config.err") != 0) missing.push(name);
  }
  return missing;
}
export function prepareBindings(root: string, cxx: string): boolean {
  const base: string = normalizePath(root + "/runtime/bindings");
  let names: string[] = [];
  for (const file of files(base)) { const parts: string[] = file.split("/"); if (parts.length == 2 && parts[1] == "estatic.config.json") names.push(parts[0]); }
  names.sort();
  for (const name of names) { const missing: string[] = missingPackages(base + "/" + name); if (missing.length > 0) { print("omitida binding " + name + ": faltan paquetes (" + missing.join(", ") + ")"); continue; } let result = new NativeBuild(); if (!nativeLibrary(name, base + "/" + name, compilerC(), cxx, result, true)) return false; print("binding " + name + ": " + result.archives.join(" ")); }
  return true;
}
