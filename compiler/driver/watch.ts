// etsc watch: reconstruye el proyecto cuando cambia una de sus fuentes.
//
//   etsc watch [build|run] [entrada] [opciones de build] [-- argumentos]
//
// Cada construcción es un `etsc build` aparte, que deja en un fichero
// (--watch-list) el ejecutable y los ficheros que ha usado. Se vigilan por su
// metadata (sin libuv: el compilador no lo enlaza). Con `run`, el programa se
// lanza tras cada construcción correcta y se detiene antes de la siguiente.
import { exists, fileMetadata, files, hostError, launch, pause, poll, readText, remove, temporaryDirectory, terminate } from "../platform/index";
import { exitProcess } from "estatic:process/args";

const pollMs: number = 200;
// Espera a que el editor termine de escribir antes de construir.
const settleMs: number = 100;

// Lo que deja --watch-list: una línea por dato, "bin\t<ruta>" o "in\t<ruta>".
export class WatchList {
  binary: string; inputs: string[];
  constructor() { this.binary = ""; this.inputs = []; }
}
export function parseWatchList(text: string): WatchList {
  let list: WatchList = new WatchList();
  for (const line of text.split("\n")) {
    if (line.startsWith("bin\t")) list.binary = line.slice(4, line.length);
    else if (line.startsWith("in\t")) { const file: string = line.slice(3, line.length); if (!list.inputs.includes(file)) list.inputs.push(file); }
  }
  return list;
}
export function formatWatchList(binary: string, inputs: string[]): string {
  let lines: string[] = [];
  if (binary != "") lines.push("bin\t" + binary);
  for (const file of inputs) lines.push("in\t" + file);
  return lines.join("\n") + "\n";
}

function fail(message: string, status: number = 1): void { printError("etsc watch: " + message); exitProcess(status); }

// Fuentes bajo un directorio. Solo se usa cuando la construcción ha fallado: el
// arreglo puede ser crear un módulo que aún no existe.
function sourcesUnder(directory: string): string[] {
  let result: string[] = [];
  for (const name of files(directory)) {
    if (!(name.endsWith(".ts") || name.endsWith(".ets") || name.endsWith(".json"))) continue;
    const path: string = "/" + name;
    if (path.includes("/node_modules/") || path.includes("/.") || path.includes("/build/")) continue;
    result.push(directory + "/" + name);
  }
  result.sort();
  return result;
}
function snapshot(inputs: string[], directory: string): string {
  let lines: string[] = [];
  for (const file of inputs) lines.push(file + "\t" + (exists(file) ? fileMetadata(file) : "-"));
  if (directory != "") for (const file of sourcesUnder(directory)) lines.push(file + "\t" + fileMetadata(file));
  return lines.join("\n");
}
function parentDirectory(path: string): string {
  const slash: number = path.lastIndexOf("/");
  return slash < 0 ? "." : slash == 0 ? "/" : path.slice(0, slash);
}
function stopProcess(pid: number): void {
  terminate(pid);
  // Si ignora SIGTERM, a los 2 s se le manda SIGKILL.
  for (let waited: number = 0; poll(pid) < 0; waited = waited + 20) {
    if (waited == 2000) { const killer: number = launch(["kill", "-9", numberToString(pid)]); while (killer >= 0 && poll(killer) < 0) pause(5); }
    pause(20);
  }
}
// El valor de las opciones que llevan uno: no puede confundirse con la entrada.
function takesValue(option: string): number {
  if (option == "--alias") return 2;
  return ["-o", "--binary", "--from-ir", "--emit-ir", "--config", "--cxx", "--root", "--cache", "--cxx-flag", "--link-flag", "--library", "--jobs", "--target", "--max-errors"].includes(option) ? 1 : 0;
}

export function watchCommand(compiler: string, args: string[]): void {
  let at: number = 0; let mode: string = "build";
  if (args.length > 0 && (args[0] == "build" || args[0] == "run")) { mode = args[0]; at = 1; }
  let options: string[] = []; let programArgs: string[] = []; let entry: string = ""; let config: string = ""; let wasmTarget: boolean = false;
  for (; at < args.length; at = at + 1) {
    const arg: string = args[at];
    if (arg == "--") { for (let k: number = at + 1; k < args.length; k = k + 1) programArgs.push(args[k]); break; }
    if (["--check", "--format", "--stdin-file", "--emit-interface", "--from-ir", "--watch-list"].includes(arg)) fail("no admite " + arg, 2);
    options.push(arg);
    const values: number = takesValue(arg);
    for (let k: number = 0; k < values && at + 1 < args.length; k = k + 1) {
      at = at + 1;
      options.push(args[at]);
      if (arg == "--config") config = args[at];
      if (arg == "--target") wasmTarget = args[at] == "wasm";
    }
    if (values == 0 && !arg.startsWith("-")) entry = arg;
  }
  if (programArgs.length > 0 && mode != "run") fail("los argumentos del programa requieren run", 2);
  const directory: string = temporaryDirectory();
  if (directory == "") fail(hostError());
  const listFile: string = directory + "/inputs";
  // Raíz en la que se buscan módulos nuevos si la construcción falla.
  const base: string = parentDirectory(entry != "" ? entry : config);
  let command: string[] = [compiler, "build"];
  for (const option of options) command.push(option);
  command.push("--watch-list"); command.push(listFile);
  let inputs: string[] = [];
  if (entry != "") inputs.push(entry);
  if (config != "") inputs.push(config);
  let program: number = -1;
  while (true) {
    if (program >= 0) { stopProcess(program); program = -1; }
    if (exists(listFile)) remove(listFile);
    const started: string = snapshot(inputs, "");
    const build: number = launch(command);
    if (build < 0) fail(hostError());
    let status: number = poll(build);
    // Un cambio durante la construcción la descarta: se empieza otra.
    let restart: boolean = false;
    while (status < 0) {
      pause(20);
      if (snapshot(inputs, "") != started) { stopProcess(build); restart = true; status = 1; }
      else status = poll(build);
    }
    if (restart) { pause(settleMs); continue; }
    // Un error de uso (2) no se arregla editando las fuentes.
    if (status == 2) exitProcess(2);
    const list: WatchList = parseWatchList(exists(listFile) ? readText(listFile) : "");
    if (list.inputs.length > 0) inputs = list.inputs;
    const scan: string = status == 0 ? "" : base;
    if (status == 0 && mode == "run") {
      const targetPath: string = list.binary.startsWith("/") || list.binary.startsWith(".") ? list.binary : "./" + list.binary;
      let run: string[] = [];
      if (wasmTarget || targetPath.endsWith(".wasm")) {
        const mjsPath: string = targetPath.endsWith(".wasm") ? targetPath.slice(0, targetPath.length - 5) + ".mjs" : targetPath + ".mjs";
        run.push("node");
        run.push(mjsPath);
      } else {
        run.push(targetPath);
      }
      for (const arg of programArgs) run.push(arg);
      program = launch(run);
      if (program < 0) fail(hostError());
    }
    printError("etsc watch: " + (status == 0 ? "vigilando " + numberToString(inputs.length) + " ficheros" : "hay errores; se reintenta al cambiar una fuente"));
    const baseline: string = snapshot(inputs, scan);
    while (true) {
      pause(scan == "" ? pollMs : pollMs * 3);
      if (program >= 0) {
        const finished: number = poll(program);
        if (finished >= 0) { program = -1; printError("etsc watch: el programa terminó con " + numberToString(finished)); }
      }
      if (snapshot(inputs, scan) != baseline) break;
    }
    // Deja que termine de escribirse.
    let last: string = snapshot(inputs, scan); pause(settleMs);
    for (let next: string = snapshot(inputs, scan); next != last; next = snapshot(inputs, scan)) { last = next; pause(settleMs); }
    printError("etsc watch: cambio detectado; reconstruyendo");
  }
}
