// etsc install: librerías desde un repositorio git (#192).
//
//   etsc install <url> [versión] [-g | --global]   descarga, alias y dependencia
//   etsc install                                   vuelve a descargar las que falten
//
// La librería se descarga (etiqueta v<versión>, <versión> o rama) en
// .build/deps/<nombre>@<ref>/ del proyecto, o con -g en la carpeta global
// ($XDG_DATA_HOME o ~/.local/share)/estatic/deps/. En estatic.config.json se
// escribe el alias <nombre> → ruta absoluta y, en `dependencies`, la URL, la
// versión y el commit: con eso `etsc install` sin argumentos la recupera en otra
// máquina y reescribe la ruta. Nunca se ejecuta nada de la librería.
//
// Una librería no tiene punto de entrada: se importa módulo a módulo
// ("<nombre>/<módulo>"). Sus propias `dependencies` se instalan también y se
// apuntan en el proyecto con "indirect": true (como `// indirect` de go.mod),
// así todo el árbol queda fijado en un solo sitio. Una sola versión por nombre:
// manda la directa del proyecto; entre indirectas, la más alta (con aviso).
import { canonicalFile, temporaryDirectory, environment, exists, readText, writeText, rename, directories, currentDirectory, objectKeys, hostError, now } from "../platform/index";
import { jsonObjectGet, jsonAsString, jsonAsBool, jsonIsObject, jsonIsBool } from "estatic:json";
import { exitProcess } from "estatic:process/args";
import { normalizePath } from "estatic:path";
import { PathAlias } from "../modules/index";
import { parseConfig, configStrings } from "./config";
import { parseVersionTags, versionParts, versionBefore, run } from "./update";
import { rootObject, setMember, ensureObject, memberObject } from "./jsonedit";

function packageError(message: string, status: number = 1): void { printError(message); exitProcess(status); }

function absolutePath(path: string): string { let result: string = normalizePath(path.startsWith("/") ? path : currentDirectory() + "/" + path); while (result.length > 1 && result.endsWith("/")) result = result.slice(0, result.length - 1); return result; }
function joinPath(base: string, path: string): string { return normalizePath(path.startsWith("/") ? path : base + "/" + path); }

export function globalDependencies(): string {
  let data: string = environment("XDG_DATA_HOME");
  if (data == "") { const home: string = environment("HOME"); if (home == "") packageError("No se conoce la carpeta personal (HOME) para -g"); data = home + "/.local/share"; }
  return normalizePath(data + "/estatic/deps");
}

const defaultRegistry: string = "https://github.com/estatic-lib";

function registryBase(): string {
  let base: string = environment("ESTC_LIB_REGISTRY");
  if (base == "") base = defaultRegistry;
  while (base.length > 1 && base.endsWith("/")) base = base.slice(0, base.length - 1);
  return base;
}

// Nombre corto ("sqlite") → https://github.com/estatic-lib/sqlite
// Propietario/repo ("realprosl/easy-ui") → https://github.com/realprosl/easy-ui (si no es ruta local)
// URL completa (https://, file://, git@…, ruta local) → tal cual.
export function resolvePackageUrl(spec: string): string {
  if (spec == "") return "";
  if (spec.includes("://") || spec.startsWith("git@") || spec.startsWith("/") || spec.startsWith("./") || spec.startsWith("../") || spec.includes(":")) return spec;
  if (exists(spec)) return spec;
  if (spec.includes("/")) return "https://github.com/" + spec;
  return registryBase() + "/" + spec;
}

// https://github.com/u/estatic-parser.git → estatic-parser
export function nameFromUrl(url: string): string {
  let text: string = url; while (text.endsWith("/")) text = text.slice(0, text.length - 1);
  if (text.endsWith(".git")) text = text.slice(0, text.length - 4);
  let start: number = 0; for (let k: number = 0; k < text.length; k = k + 1) { const c: string = text.charAt(k); if (c == "/" || c == ":") start = k + 1; }
  return text.slice(start, text.length);
}

function checkedName(name: string, origin: string): string {
  if (name == "" || name.startsWith(".") || name.startsWith("-")) packageError("Nombre de librería inválido '" + name + "' (" + origin + ")");
  for (let k: number = 0; k < name.length; k = k + 1) {
    const c: number = name.charCodeAt(k);
    const ok: boolean = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c == 46 || c == 95 || c == 45;
    if (!ok) packageError("Nombre de librería inválido '" + name + "' (" + origin + "): solo se permiten letras, cifras, '.', '_' y '-'");
  }
  return name;
}

function checkedUrl(url: string): string {
  if (url == "" || url.startsWith("-")) packageError("URL de repositorio inválida: '" + url + "'");
  return url;
}

function checkedReference(reference: string): string {
  if (reference == "" || reference.startsWith("-") || reference.startsWith("/") || reference.includes("..") || reference.includes("/") || reference.includes("\\")) {
    packageError("Referencia de repositorio inválida: '" + reference + "'");
  }
  return reference;
}

function gitProtocolArgs(url: string): string[] {
  const isLocal: boolean = url.startsWith("file://") || url.startsWith("/") || url.startsWith("./") || url.startsWith("../");
  if (isLocal) return ["-c", "protocol.allow=never", "-c", "protocol.file.allow=always"];
  return ["-c", "protocol.allow=never", "-c", "protocol.https.allow=always", "-c", "protocol.ssh.allow=always"];
}

function remoteRefs(url: string, kind: string, work: string): string[] {
  checkedUrl(url);
  const file: string = work + "/refs-" + kind.slice(2, kind.length);
  let cmd: string[] = ["git"];
  for (const a of gitProtocolArgs(url)) cmd.push(a);
  cmd.push("ls-remote"); cmd.push(kind); cmd.push("--"); cmd.push(url);
  if (run(cmd, file, file + ".err") != 0) packageError("No se puede leer el repositorio " + url + "\nayuda: comprueba la URL, tu conexión y que tengas acceso (git ls-remote " + url + ")");
  let names: string[] = []; const prefix: string = kind == "--tags" ? "refs/tags/" : "refs/heads/";
  for (const line of readText(file).split("\n")) { const at: number = line.indexOf(prefix, 0); if (at >= 0) { const name: string = line.slice(at + prefix.length, line.length); if (!name.endsWith("^{}") && !names.includes(name)) names.push(name); } }
  return names;
}

function tagLines(tags: string[]): string { let lines: string[] = []; for (const tag of tags) lines.push("refs/tags/" + tag); return lines.join("\n"); }

// Etiqueta v<versión> o <versión>, o una rama; sin versión, la última vX.Y.Z (o main/master si no hay etiquetas).
export function resolveReference(url: string, version: string, work: string): string {
  checkedUrl(url);
  const tags: string[] = remoteRefs(url, "--tags", work);
  if (version == "") {
    const versions: string[] = parseVersionTags(tagLines(tags));
    if (versions.length > 0) return versions[versions.length - 1];
    const heads: string[] = remoteRefs(url, "--heads", work);
    if (heads.includes("main")) return "main";
    if (heads.includes("master")) return "master";
    packageError(url + " no tiene versiones publicadas (etiquetas vX.Y.Z)\nayuda: indica una etiqueta o una rama: etsc install " + url + " <versión>");
  }
  if (!version.startsWith("v") && tags.includes("v" + version)) return "v" + version;
  if (tags.includes(version)) return version;
  if (remoteRefs(url, "--heads", work).includes(version)) return version;
  const versions: string[] = parseVersionTags(tagLines(tags));
  let recent: string[] = []; for (let k: number = versions.length - 1; k >= 0 && recent.length < 5; k = k - 1) recent.push(versions[k]);
  packageError("No existe la versión " + version + " en " + url + (recent.length > 0 ? "\nayuda: versiones recientes: " + recent.join(", ") : "\nayuda: no hay etiquetas vX.Y.Z; indica una etiqueta o una rama existente"));
  return "";
}

export class Downloaded { name: string; path: string; commit: string; constructor(name: string, path: string, commit: string) { this.name = name; this.path = path; this.commit = commit; } }

function libraryName(directory: string, url: string): string {
  const file: string = directory + "/estatic.config.json";
  if (exists(file)) { const name: string = jsonAsString(jsonObjectGet(parseConfig(readText(file)), "name")); if (name != "") return name; }
  return nameFromUrl(url);
}

function verifyCommit(name: string, reference: string, url: string, actual: string, expected: string, cleanup: string = ""): void {
  if (expected == "" || actual == expected) return;
  if (cleanup != "") run(["rm", "-rf", cleanup]);
  packageError("'" + name + "' " + reference + " ha cambiado: el proyecto fijó el commit " + expected + ", pero se obtuvo " + actual + "\nayuda: si el cambio es legítimo, reinstala explícitamente con: etsc install " + url + " " + reference);
}

// Descarga `reference` en <destino>/<nombre>@<reference>; si ya está, la reutiliza.
export function download(url: string, reference: string, destination: string, wanted: string, work: string, expectedCommit: string = ""): Downloaded {
  checkedUrl(url);
  checkedReference(reference);
  if (wanted != "") {
    checkedName(wanted, "estatic.config.json");
    const known: string = destination + "/" + wanted + "@" + reference;
    if (exists(known + "/.estatic-commit")) {
      const existing: string = readText(known + "/.estatic-commit").trim();
      verifyCommit(wanted, reference, url, existing, expectedCommit);
      return new Downloaded(wanted, known, existing);
    }
  }
  if (!directories(destination)) packageError("No se puede crear " + destination + ": " + hostError());
  const staging: string = destination + "/.descarga-" + numberToString(Math.floor(now()));
  let cloneCmd: string[] = ["git"];
  for (const a of gitProtocolArgs(url)) cloneCmd.push(a);
  cloneCmd.push("-c"); cloneCmd.push("advice.detachedHead=false");
  cloneCmd.push("clone"); cloneCmd.push("-q"); cloneCmd.push("--depth"); cloneCmd.push("1"); cloneCmd.push("--branch"); cloneCmd.push(reference); cloneCmd.push("--"); cloneCmd.push(url); cloneCmd.push(staging);
  if (run(cloneCmd, "", work + "/clone.err") != 0) {
    run(["rm", "-rf", staging]); packageError("No se pudo descargar " + url + " (" + reference + ")\n" + readText(work + "/clone.err").trim());
  }
  run(["git", "-C", staging, "rev-parse", "HEAD"], work + "/commit"); const commit: string = readText(work + "/commit").trim();
  run(["rm", "-rf", staging + "/.git"]);
  writeText(staging + "/.estatic-commit", commit + "\n");
  const rawName: string = wanted != "" ? wanted : libraryName(staging, url);
  // Validar el nombre antes de formar la ruta de destino (evita salir de destination).
  if (rawName == "" || rawName.startsWith(".") || rawName.startsWith("-")) { run(["rm", "-rf", staging]); checkedName(rawName, url); }
  for (let k: number = 0; k < rawName.length; k = k + 1) {
    const c: number = rawName.charCodeAt(k);
    const ok: boolean = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c == 46 || c == 95 || c == 45;
    if (!ok) { run(["rm", "-rf", staging]); checkedName(rawName, url); }
  }
  const name: string = rawName;
  verifyCommit(name, reference, url, commit, expectedCommit, staging);
  const target: string = destination + "/" + name + "@" + reference;
  if (exists(target + "/.estatic-commit")) {
    const existing: string = readText(target + "/.estatic-commit").trim();
    run(["rm", "-rf", staging]);
    verifyCommit(name, reference, url, existing, expectedCommit);
    return new Downloaded(name, target, existing);
  }
  if (exists(target)) run(["rm", "-rf", target]);
  if (!rename(staging, target)) { run(["rm", "-rf", staging]); packageError("No se pudo publicar " + target + ": " + hostError()); }
  return new Downloaded(name, target, commit);
}

// --- Escritura de estatic.config.json y tsconfig.json ----------------------

function edited(text: string, file: string): string {
  if (text == "") packageError("No se puede editar " + file + " automáticamente (JSON con claves entre comillas)\nayuda: añade el alias y la dependencia a mano");
  return text;
}

// Dentro del proyecto, relativa a su estatic.config.json: el fichero vale tal cual en otra máquina.
function projectPath(configFile: string, path: string): string {
  const base: string = absolutePath(configFile.lastIndexOf("/") >= 0 ? configFile.slice(0, configFile.lastIndexOf("/")) : ".");
  return path.startsWith(base + "/") ? "./" + path.slice(base.length + 1, path.length) : path;
}

export function recordDependency(configFile: string, name: string, url: string, reference: string, commit: string, shared: boolean, path: string, indirect: boolean = false): void {
  let text: string = readText(configFile); const root: number = rootObject(text); if (root < 0) edited("", configFile);
  text = edited(ensureObject(text, root, "aliases"), configFile);
  text = edited(setMember(text, memberObject(text, root, "aliases"), name, JSON.stringify(projectPath(configFile, path))), configFile);
  text = edited(ensureObject(text, root, "dependencies"), configFile);
  const entry: string = "{ \"url\": " + JSON.stringify(url) + ", \"version\": " + JSON.stringify(reference) + ", \"commit\": " + JSON.stringify(commit) + ", \"global\": " + (shared ? "true" : "false") + (indirect ? ", \"indirect\": true" : "") + " }";
  text = edited(setMember(text, memberObject(text, root, "dependencies"), name, entry), configFile);
  if (!writeText(configFile, text)) packageError(hostError());
}

// Ruta para tsconfig: absoluta tal cual; relativa, con "./" delante.
function tsPath(path: string): string { return path.startsWith("/") || path.startsWith("./") || path.startsWith("../") ? path : "./" + path; }

// aliases de estatic.config.json → compilerOptions.paths de tsconfig.json, para
// que tsserver resuelva los mismos imports. Solo añade o actualiza las entradas
// de los alias (los paths escritos a mano se conservan) y no escribe si no cambia.
export function syncTsconfig(base: string, config: JsonValue): boolean {
  const file: string = base + "/tsconfig.json"; if (!exists(file)) return false;
  const aliases: JsonValue = jsonObjectGet(config, "aliases"); const names: string[] = objectKeys(aliases); if (names.length == 0) return false;
  const original: string = readText(file); let text: string = original;
  const root: number = rootObject(text);
  if (root >= 0) text = ensureObject(text, root, "compilerOptions");
  if (text != "") text = ensureObject(text, memberObject(text, root, "compilerOptions"), "paths");
  for (const name of names) {
    if (text == "") break;
    const target: string = tsPath(jsonAsString(jsonObjectGet(aliases, name)));
    // Una librería solo se importa por módulo ("<nombre>/…"); un alias propio también a secas.
    if (!jsonIsObject(jsonObjectGet(jsonObjectGet(config, "dependencies"), name))) text = setMember(text, memberObject(text, memberObject(text, root, "compilerOptions"), "paths"), name, "[" + JSON.stringify(target) + "]");
    if (text != "") text = setMember(text, memberObject(text, memberObject(text, root, "compilerOptions"), "paths"), name + "/*", "[" + JSON.stringify(target + "/*") + "]");
  }
  if (text == "") { printError("aviso: no se pudo sincronizar los alias con " + file + " (edítalo a mano: compilerOptions.paths)"); return false; }
  if (text == original) return false;
  writeText(file, text); return true;
}

// --- Uso desde build/run/check ---------------------------------------------

export function dependencyTarget(config: JsonValue, base: string, name: string): string {
  const alias: string = jsonAsString(jsonObjectGet(jsonObjectGet(config, "aliases"), name));
  return alias == "" ? "" : joinPath(base, alias);
}

// Comprueba que las dependencias (directas e indirectas) estén descargadas y
// devuelve los alias internos de cada librería: los de su estatic.config.json
// con ruta relativa (sus carpetas). Los que apuntan a sus dependencias no hacen
// falta: cada dependencia ya es un alias del proyecto con su propio nombre.
export function dependencyAliases(config: JsonValue, base: string, known: PathAlias[]): PathAlias[] {
  let result: PathAlias[] = []; let names: string[] = []; for (const alias of known) names.push(alias.name);
  const dependencies: JsonValue = jsonObjectGet(config, "dependencies");
  for (const name of objectKeys(dependencies)) {
    const target: string = dependencyTarget(config, base, name); const info: JsonValue = jsonObjectGet(dependencies, name);
    if (target == "" || !exists(target)) packageError("Falta la dependencia '" + name + "' (" + jsonAsString(jsonObjectGet(info, "url")) + " " + jsonAsString(jsonObjectGet(info, "version")) + ")\nayuda: etsc install descarga las dependencias que falten", 1);
    if (!exists(target + "/estatic.config.json")) continue;
    const library: JsonValue = parseConfig(readText(target + "/estatic.config.json")); const aliases: JsonValue = jsonObjectGet(library, "aliases");
    // Ámbito = carpeta real de la librería (los ficheros llegan al loader canónicos).
    const canonicalConfig: string = canonicalFile(target + "/estatic.config.json"); const scope: string = canonicalConfig.slice(0, canonicalConfig.lastIndexOf("/"));
    for (const inner of objectKeys(aliases)) if (!jsonAsString(jsonObjectGet(aliases, inner)).startsWith("/") && !jsonIsObject(jsonObjectGet(jsonObjectGet(library, "dependencies"), inner))) result.push(new PathAlias(inner, joinPath(target, jsonAsString(jsonObjectGet(aliases, inner))), scope));
  }
  return result;
}

// Carpetas canónicas de las dependencias descargadas (las rutas de los
// módulos llegan canónicas al IR), para darles cabecera y caché propias.
export function dependencyRoots(config: JsonValue, base: string): string[] {
  let roots: string[] = []; const dependencies: JsonValue = jsonObjectGet(config, "dependencies");
  for (const name of objectKeys(dependencies)) {
    const target: string = dependencyTarget(config, base, name); if (target == "") continue;
    const marker: string = canonicalFile(target + "/.estatic-commit"); if (marker == "") continue;
    const root: string = marker.slice(0, marker.lastIndexOf("/")); if (!roots.includes(root)) roots.push(root);
  }
  return roots;
}

// linkFlags y linkLibraries que declaran las librerías (p. ej. -lsqlite3).
export function dependencyLinkFlags(config: JsonValue, base: string): string[] {
  let flags: string[] = []; const dependencies: JsonValue = jsonObjectGet(config, "dependencies");
  for (const name of objectKeys(dependencies)) {
    const target: string = dependencyTarget(config, base, name);
    if (target == "" || !exists(target + "/estatic.config.json")) continue;
    const library: JsonValue = parseConfig(readText(target + "/estatic.config.json"));
    for (const flag of configStrings(jsonObjectGet(jsonObjectGet(library, "compiler"), "linkFlags"))) if (!flags.includes(flag)) flags.push(flag);
    for (const name2 of configStrings(jsonObjectGet(library, "linkLibraries"))) if (!flags.includes("-l" + name2)) flags.push("-l" + name2);
  }
  return flags;
}

// --- etsc install ----------------------------------------------------------------

export function installCommand(args: string[]): void {
  const work: string = temporaryDirectory(); if (work == "") packageError(hostError());
  let url: string = ""; let version: string = ""; let globalFlag: boolean = false; let configFile: string = "estatic.config.json";
  for (let k: number = 1; k < args.length; k = k + 1) {
    const arg: string = args[k];
    if (arg == "-g" || arg == "--global") globalFlag = true;
    else if (arg == "--config") { k = k + 1; if (k >= args.length) packageError("Falta un valor para --config", 2); configFile = args[k]; }
    else if (arg.startsWith("-")) packageError("Uso: etsc install <nombre|url-git> [versión] [-g | --global]\n       etsc install                 descarga las dependencias que falten", 2);
    else if (url == "") url = arg; else if (version == "") version = arg;
    else packageError("Uso: etsc install <nombre|url-git> [versión] [-g | --global]", 2);
  }
  if (!exists(configFile)) packageError("No hay " + configFile + " en esta carpeta\nayuda: ejecuta etsc install desde la raíz del proyecto (o crea uno con etsc init)");
  const base: string = absolutePath(configFile.lastIndexOf("/") >= 0 ? configFile.slice(0, configFile.lastIndexOf("/")) : ".");
  const config: JsonValue = parseConfig(readText(configFile));
  const dependencies: JsonValue = jsonObjectGet(config, "dependencies");
  if (url == "") {
    // Recuperar lo que falte (otra máquina, carpeta borrada, otro usuario).
    let fetched: number = 0;
    for (const name of objectKeys(dependencies)) {
      checkedName(name, configFile);
      const info: JsonValue = jsonObjectGet(dependencies, name); const target: string = dependencyTarget(config, base, name);
      const depUrl: string = resolvePackageUrl(jsonAsString(jsonObjectGet(info, "url"))); const reference: string = jsonAsString(jsonObjectGet(info, "version"));
      const pinnedCommit: string = jsonAsString(jsonObjectGet(info, "commit"));
      if (target != "" && exists(target)) {
        if (pinnedCommit != "" && exists(target + "/.estatic-commit")) {
          verifyCommit(name, reference, depUrl, readText(target + "/.estatic-commit").trim(), pinnedCommit);
        }
        continue;
      }
      const isGlobal: boolean = jsonIsBool(jsonObjectGet(info, "global")) && jsonAsBool(jsonObjectGet(info, "global"));
      if (depUrl == "" || reference == "") packageError("La dependencia '" + name + "' no tiene url y version en " + configFile);
      print("Descargando " + name + " " + reference);
      const got: Downloaded = download(depUrl, reference, isGlobal ? globalDependencies() : base + "/.build/deps", name, work, pinnedCommit);
      const indirect: boolean = jsonIsBool(jsonObjectGet(info, "indirect")) && jsonAsBool(jsonObjectGet(info, "indirect"));
      recordDependency(configFile, name, depUrl, reference, got.commit, isGlobal, got.path, indirect); fetched = fetched + 1;
    }
    syncTsconfig(base, parseConfig(readText(configFile)));
    run(["rm", "-rf", work]);
    print(fetched == 0 ? "Todas las dependencias están descargadas" : "✓ " + numberToString(fetched) + " dependencia(s) descargada(s)");
    return;
  }
  url = checkedUrl(resolvePackageUrl(url));
  const reference: string = resolveReference(url, version, work);
  print("Descargando " + nameFromUrl(url) + " " + reference);
  const got: Downloaded = download(url, reference, globalFlag ? globalDependencies() : base + "/.build/deps", "", work);
  // Un alias propio con el mismo nombre no se pisa.
  if (jsonAsString(jsonObjectGet(jsonObjectGet(config, "aliases"), got.name)) != "" && !jsonIsObject(jsonObjectGet(dependencies, got.name)))
    packageError("Ya hay un alias '" + got.name + "' en " + configFile + " que no es una dependencia\nayuda: renómbralo o bórralo antes de añadir la librería");
  recordDependency(configFile, got.name, url, reference, got.commit, globalFlag, got.path);
  installIndirect(configFile, base, got.name, got.path, globalFlag, work);
  syncTsconfig(base, parseConfig(readText(configFile)));
  run(["rm", "-rf", work]);
  print("✓ " + got.name + " " + reference + " → " + got.path + "\n  import { … } from \"" + got.name + "/<módulo>\"");
}

// Instala las `dependencies` del estatic.config.json de una librería (y las de
// éstas) y las apunta en el proyecto como indirectas.
function installIndirect(configFile: string, base: string, owner: string, library: string, shared: boolean, work: string): void {
  if (!exists(library + "/estatic.config.json")) return;
  const wanted: JsonValue = jsonObjectGet(parseConfig(readText(library + "/estatic.config.json")), "dependencies");
  for (const name of objectKeys(wanted)) {
    checkedName(name, owner);
    const info: JsonValue = jsonObjectGet(wanted, name);
    const depUrl: string = checkedUrl(resolvePackageUrl(jsonAsString(jsonObjectGet(info, "url")))); const version: string = jsonAsString(jsonObjectGet(info, "version"));
    const pinnedCommit: string = jsonAsString(jsonObjectGet(info, "commit"));
    if (depUrl == "" || version == "") packageError("La dependencia '" + name + "' de " + owner + " no tiene url y version en su estatic.config.json");
    const current: JsonValue = jsonObjectGet(jsonObjectGet(parseConfig(readText(configFile)), "dependencies"), name);
    if (jsonIsObject(current)) {
      const have: string = jsonAsString(jsonObjectGet(current, "version"));
      const tag: string = versionParts(version).length == 3 && !version.startsWith("v") ? "v" + version : version;
      if (have == tag || have == version) continue;
      const direct: boolean = !(jsonIsBool(jsonObjectGet(current, "indirect")) && jsonAsBool(jsonObjectGet(current, "indirect")));
      const newer: boolean = versionParts(have).length == 3 && versionParts(tag).length == 3 && versionBefore(have, tag);
      if (direct || !newer) { printError("aviso: " + owner + " pide " + name + " " + version + "; se usa " + have + (direct ? " (instalada directamente)" : "")); continue; }
      printError("aviso: " + owner + " pide " + name + " " + version + "; se cambia " + have + " por esa versión");
    }
    const reference: string = resolveReference(depUrl, version, work);
    print("Descargando " + name + " " + reference + " (dependencia de " + owner + ")");
    const got: Downloaded = download(depUrl, reference, shared ? globalDependencies() : base + "/.build/deps", name, work, pinnedCommit);
    recordDependency(configFile, name, depUrl, reference, got.commit, shared, got.path, true);
    installIndirect(configFile, base, name, got.path, shared, work);
  }
}
