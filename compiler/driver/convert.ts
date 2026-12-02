// etsc convert (#161): TypeScript → ETS con el propio compilador.
//
// Se analiza el fichero con el parser en modo "inferir retornos" (una función
// sin `: Tipo` no da E1002) y se usan los tipos que deduce el checker para
// escribir lo que el dialecto exige y TypeScript deja implícito:
//   - el tipo de retorno de funciones y métodos;
//   - los imports de Node ("fs", "node:fs"…) como librerías estatic:*.
// Después se comprueba el resultado como siempre: lo que el dialecto sigue sin
// aceptar se lista en el informe con su código del catálogo.
import { normalizePath } from "estatic:path";
import { ModuleLoader, LoaderOptions, setSourceOverride } from "../modules/index";
import { analyzeProject } from "../checker/index";
import { setInferReturnTypes, NodeKind, AttributeKind, EdgeRole, AstNode } from "../parser/index";
import { exists, files, readText, writeText, hostError, currentDirectory } from "../platform/index";
import { exitProcess } from "estatic:process/args";

export class ConvertEdit {
  offset: number; remove: number; text: string;
  constructor(offset: number, remove: number, text: string) { this.offset = offset; this.remove = remove; this.text = text; }
}
export class ConvertNote {
  line: number; code: string; message: string;
  constructor(line: number, code: string, message: string) { this.line = line; this.code = code; this.message = message; }
}
export class ConvertResult {
  text: string; changes: string[]; remaining: ConvertNote[];
  constructor(text: string) { this.text = text; this.changes = []; this.remaining = []; }
}

// "(number,string)=>Promise<T>" → "Promise<T>": lo que va tras el `=>` de primer nivel.
function signatureReturn(signature: string): string {
  let depth: number = 0;
  for (let k: number = 0; k + 1 < signature.length; k = k + 1) {
    const c: string = signature.charAt(k);
    if (c == "(" || c == "<" || c == "[" || c == "{") depth = depth + 1;
    else if (c == ")" || c == "]" || c == "}") depth = depth - 1;
    else if (c == ">" && signature.charAt(k - 1) != "=") depth = depth - 1;
    else if (c == "=" && signature.charAt(k + 1) == ">" && depth == 0) return signature.slice(k + 2, signature.length);
  }
  return "";
}
// Un tipo que el dialecto entiende escrito tal cual (sin tipos internos del checker).
function writableType(text: string): boolean {
  if (text == "" || text.includes("$lit:") || text.includes("!") || text.includes("<error>") || text.includes("pending") || text.includes("__")) return false;
  return true;
}
function lineOf(text: string, offset: number): number {
  let line: number = 1; for (let k: number = 0; k < offset && k < text.length; k = k + 1) if (text.charAt(k) == "\n") line = line + 1;
  return line;
}
// Posición justo después del `)` de los parámetros: el último `)` antes del cuerpo.
function afterParameters(text: string, bodyStart: number): number {
  let at: number = bodyStart - 1;
  while (at >= 0 && (text.charAt(at) == " " || text.charAt(at) == "\t" || text.charAt(at) == "\n" || text.charAt(at) == "\r")) at = at - 1;
  return at >= 0 && text.charAt(at) == ")" ? at + 1 : -1;
}
function applyEdits(text: string, edits: ConvertEdit[]): string {
  // De atrás hacia delante: los offsets de las ediciones anteriores no se mueven.
  let ordered: ConvertEdit[] = [];
  for (const edit of edits) { let at: number = ordered.length; while (at > 0 && ordered[at - 1].offset < edit.offset) at = at - 1; ordered.splice(at, 0, edit); }
  let result: string = text;
  for (const edit of ordered) result = result.slice(0, edit.offset) + edit.text + result.slice(edit.offset + edit.remove, result.length);
  return result;
}

// Los imports de Node que tienen librería estatic:* con el mismo nombre.
function estaticModule(library: string, specifier: string): string {
  const name: string = specifier.startsWith("node:") ? specifier.slice(5, specifier.length) : specifier;
  if (name == "" || name.includes("/") || name.startsWith(".")) return "";
  return exists(library + "/" + name + ".ts") ? "estatic:" + name : "";
}

function analyze(file: string, text: string, options: LoaderOptions, infer: boolean): ConvertResult {
  setSourceOverride(file, text); setInferReturnTypes(infer);
  let loader = new ModuleLoader(options); const graph = loader.load(file);
  let result = new ConvertResult(text);
  let module: number = -1;
  for (let m: number = 0; m < graph.modules.length; m = m + 1) if (graph.modules[m].file == file) module = m;
  if (module < 0) { setInferReturnTypes(false); return result; }
  let edits: ConvertEdit[] = [];
  const nodes: rc<AstNode>[] = graph.modules[module].cached.result.ast.nodes;
  // Primero los imports: un módulo de Node sin resolver para la carga entera.
  if (infer) for (let id: number = 0; id < nodes.length; id = id + 1) {
    const kind: NodeKind = nodes[id].kind;
    if (kind != NodeKind.ImportDeclaration && kind != NodeKind.ExportAllDeclaration && kind != NodeKind.ExportNamedDeclaration) continue;
    const source: string = nodes[id].get(AttributeKind.Source); const target: string = estaticModule(options.library, source);
    if (target == "") continue;
    const from: number = nodes[id].start.offset; const to: number = nodes[id].end.endOffset;
    for (const quote of ["\"", "'"]) {
      const at: number = text.indexOf(quote + source + quote, from);
      if (at >= 0 && at < to) { edits.push(new ConvertEdit(at + 1, source.length, target)); result.changes.push("línea " + numberToString(lineOf(text, at)) + ": \"" + source + "\" → \"" + target + "\""); break; }
    }
  }
  if (edits.length > 0) { result.text = applyEdits(text, edits); setInferReturnTypes(false); return result; }
  if (graph.diagnostics.length > 0) {
    for (const d of graph.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, d.token.offset), d.code, d.message));
    setInferReturnTypes(false); return result;
  }
  const project = analyzeProject(graph, false);
  for (const d of project.binding.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, d.token.offset), d.code, d.message));
  for (const d of project.checked.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, d.token.offset), d.code, d.message));
  if (!infer) { setInferReturnTypes(false); return result; }
  for (let id: number = 0; id < nodes.length; id = id + 1) {
    const kind: NodeKind = nodes[id].kind;
    if (kind != NodeKind.FunctionDeclaration && kind != NodeKind.ClassMethod) continue;
    if (nodes[id].get(AttributeKind.ReturnType) != "" || nodes[id].get(AttributeKind.Name) == "constructor") continue;
    let body: number = -1;
    for (const edge of nodes[id].edges) if (edge.role == EdgeRole.Body) body = edge.node;
    if (body < 0) continue;
    const symbol: number = project.binding.files[module].declarations[id];
    const inferred: string = symbol >= 0 && symbol < project.checked.symbolTypes.length ? signatureReturn(project.checked.symbolTypes[symbol]) : "";
    const at: number = afterParameters(text, nodes[body].start.offset);
    const name: string = nodes[id].get(AttributeKind.Name);
    if (at < 0 || !writableType(inferred)) continue;
    edits.push(new ConvertEdit(at, 0, ": " + inferred));
    result.changes.push("línea " + numberToString(lineOf(text, at)) + ": " + name + "(): " + inferred);
  }
  result.text = applyEdits(text, edits);
  setInferReturnTypes(false);
  return result;
}

// Convierte el fichero: primero con inferencia (y las ediciones), luego un
// análisis normal del resultado para el informe.
export function convertSource(file: string, text: string, options: LoaderOptions): ConvertResult {
  const absolute: string = normalizePath(file);
  let options2: LoaderOptions = options; options2.cacheDirectory = "";
  // Hasta tres rondas: los imports se corrigen antes de poder analizar el resto.
  let converted: ConvertResult = analyze(absolute, text, options2, true);
  let changes: string[] = converted.changes; let previous: string = text;
  for (let round: number = 0; round < 2 && converted.text != previous; round = round + 1) {
    const next: ConvertResult = analyze(absolute, converted.text, options2, true);
    for (const change of next.changes) changes.push(change);
    previous = converted.text; converted = next;
  }
  converted.changes = changes;
  const checked: ConvertResult = analyze(absolute, converted.text, options2, false);
  let result = new ConvertResult(converted.text); result.changes = converted.changes; result.remaining = checked.remaining;
  return result;
}

// etsc convert entrada.ts [-o salida.ets]: sin -o, el resultado va a la salida estándar.
// El informe (cambios y lo que queda por resolver) va a la salida de errores.
// Sale con 0 si el resultado pasa --check y con 1 si queda algo por resolver.
export function convertCommand(args: string[], root: string): void {
  let input: string = ""; let output: string = "";
  for (let k: number = 1; k < args.length; k = k + 1) {
    if (args[k] == "-o" && k + 1 < args.length) { output = args[k + 1]; k = k + 1; }
    else if (args[k].startsWith("-") || input != "") { printError("Uso: etsc convert entrada.ts [-o salida.ets]"); exitProcess(2); }
    else input = args[k];
  }
  if (input == "") { printError("Uso: etsc convert entrada.ts [-o salida.ets]"); exitProcess(2); }
  const text: string = readText(input); if (hostError() != "") { printError(hostError()); exitProcess(1); }
  let options = new LoaderOptions();
  options.library = root + "/runtime/lib";
  for (const file of files(root + "/runtime/prelude")) if (file.endsWith(".ts")) options.prelude.push(root + "/runtime/prelude/" + file);
  const result: ConvertResult = convertSource(input.startsWith("/") ? input : normalizePath(currentDirectory() + "/" + input), text, options);
  if (output == "") print(result.text.endsWith("\n") ? result.text.slice(0, result.text.length - 1) : result.text);
  else if (!writeText(output, result.text)) { printError(hostError()); exitProcess(1); }
  for (const change of result.changes) printError("convertido: " + change);
  for (const note of result.remaining) printError("pendiente: línea " + numberToString(note.line) + ": " + (note.code == "" ? "" : note.code + ": ") + note.message);
  printError(result.remaining.length == 0 ? "etsc convert: listo, el resultado pasa --check" : "etsc convert: " + numberToString(result.remaining.length) + " pendiente(s); revisa el informe");
  exitProcess(result.remaining.length == 0 ? 0 : 1);
}
