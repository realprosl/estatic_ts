// etsc migrate (#161; antes, etsc convert): TypeScript → ETS con el propio compilador.
//
// Se analiza el fichero con el parser en modo "inferir retornos" (una función
// sin `: Tipo` no da E1002) y se usan los tipos que deduce el checker para
// escribir lo que el dialecto exige y TypeScript deja implícito:
//   - el tipo de retorno de funciones y métodos;
//   - los imports de Node ("fs", "node:fs"…) como librerías estatic:*.
// Después se comprueba el resultado como siempre: lo que el dialecto sigue sin
// aceptar se lista en el informe con su código del catálogo.
import { normalizePath } from "estatic:path";
import { ModuleLoader, LoaderOptions, nodeLibrary, setSourceOverride } from "../modules/index";
import { analyzeProject, functionReturn, TypeWriter } from "../checker/index";
import { setInferReturnTypes, NodeKind, AttributeKind, EdgeRole, AstNode } from "../parser/index";
import { exists, files, readText, writeText, hostError, currentDirectory } from "../platform/index";
import { byteIndex, plainDiagnostic, setDiagnosticCatalog } from "./diagnostics";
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
  const target: string = nodeLibrary(specifier);
  return target != "" && exists(library + "/" + target.slice(8, target.length) + ".ts") ? target : "";
}

function analyze(file: string, text: string, options: LoaderOptions, infer: boolean): ConvertResult {
  setSourceOverride(file, text); setInferReturnTypes(infer);
  // Al deducir, los any del fichero se entienden; en el informe final salen como lo que son.
  let reading: LoaderOptions = options; reading.anyValues = infer; reading.unknownValues = infer;
  let loader = new ModuleLoader(reading); const graph = loader.load(file);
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
    const from: number = byteIndex(text, nodes[id].start.offset); const to: number = byteIndex(text, nodes[id].end.endOffset);
    for (const quote of ["\"", "'"]) {
      const at: number = text.indexOf(quote + source + quote, from);
      if (at >= 0 && at < to) { edits.push(new ConvertEdit(at + 1, source.length, target)); result.changes.push("línea " + numberToString(lineOf(text, at)) + ": \"" + source + "\" → \"" + target + "\""); break; }
    }
  }
  if (edits.length > 0) { result.text = applyEdits(text, edits); setInferReturnTypes(false); return result; }
  if (graph.diagnostics.length > 0) {
    for (const d of graph.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, byteIndex(text, d.token.offset)), d.code, plainDiagnostic(d.code, d.message)));
    setInferReturnTypes(false); return result;
  }
  const project = analyzeProject(graph, false);
  for (const d of project.binding.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, byteIndex(text, d.token.offset)), d.code, plainDiagnostic(d.code, d.message)));
  for (const d of project.checked.diagnostics) if (d.file == file) result.remaining.push(new ConvertNote(lineOf(text, byteIndex(text, d.token.offset)), d.code, plainDiagnostic(d.code, d.message)));
  if (!infer) { setInferReturnTypes(false); return result; }
  const isIdent = (c: number): boolean => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c == 95 || c == 36;
  const hasWord = (hay: string, word: string): boolean => {
    let pos: number = hay.indexOf(word, 0);
    while (pos >= 0) {
      const beforeOk: boolean = pos == 0 || !isIdent(hay.charCodeAt(pos - 1));
      const end: number = pos + word.length;
      const afterOk: boolean = end >= hay.length || !isIdent(hay.charCodeAt(end));
      if (beforeOk && afterOk) return true;
      pos = hay.indexOf(word, pos + 1);
    }
    return false;
  };
  // const n: any = 5 → const n: number = 5. Los demás any se quedan como están.
  for (const sid of project.checked.spared) {
    const symbol = project.binding.symbols[sid]; if (symbol.module != module) continue; const from: number = byteIndex(text, nodes[symbol.node].start.offset); const at: number = text.indexOf(": any", from); const equals: number = text.indexOf("=", from);
    if (at < 0 || equals < at) continue;
    const afterAt: number = at + 5;
    if (afterAt < text.length && isIdent(text.charCodeAt(afterAt))) continue;
    const known: string = project.checked.symbolTypes[sid]; edits.push(new ConvertEdit(at + 2, 3, known)); result.changes.push("línea " + numberToString(lineOf(text, at)) + ": " + symbol.name + ": any → " + known);
  }
  let writer = new TypeWriter(project.graph, project.binding, project.checked);
  for (let id: number = 0; id < nodes.length; id = id + 1) {
    const kind: NodeKind = nodes[id].kind;
    if (kind != NodeKind.FunctionDeclaration && kind != NodeKind.ClassMethod) continue;
    if (nodes[id].get(AttributeKind.ReturnType) != "" || nodes[id].get(AttributeKind.Name) == "constructor") continue;
    let body: number = -1;
    for (const edge of nodes[id].edges) if (edge.role == EdgeRole.Body) body = edge.node;
    if (body < 0) continue;
    const symbol: number = project.binding.files[module].declarations[id];
    const inferred: string = symbol >= 0 && symbol < project.checked.symbolTypes.length ? writer.returnType(module, id, body, functionReturn(project.checked.symbolTypes[symbol])) : "";
    const at: number = afterParameters(text, byteIndex(text, nodes[body].start.offset));
    const name: string = nodes[id].get(AttributeKind.Name);
    // Sin tipo que se pueda escribir, la función se queda como está y sale en el informe (E1002).
    if (at < 0 || inferred == "" || hasWord(inferred, "any") || hasWord(inferred, "unknown")) continue;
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

// etsc migrate entrada.ts [-o salida.ets]: sin -o, el resultado va a la salida estándar.
// El informe (cambios y lo que queda por resolver) va a la salida de errores.
// Sale con 0 si el resultado pasa --check y con 1 si queda algo por resolver.
export function convertCommand(args: string[], root: string): void {
  let input: string = ""; let output: string = "";
  for (let k: number = 1; k < args.length; k = k + 1) {
    if (args[k] == "-o" && k + 1 < args.length) { output = args[k + 1]; k = k + 1; }
    else if (args[k].startsWith("-") || input != "") { printError("Uso: etsc migrate entrada.ts [-o salida.ets]"); exitProcess(2); }
    else input = args[k];
  }
  setDiagnosticCatalog(root);
  if (input == "") { printError("Uso: etsc migrate entrada.ts [-o salida.ets]"); exitProcess(2); }
  const text: string = readText(input); if (hostError() != "") { printError(hostError()); exitProcess(1); }
  let options = new LoaderOptions();
  options.library = root + "/runtime/lib";
  for (const file of files(root + "/runtime/prelude")) if (file.endsWith(".ts")) options.prelude.push(root + "/runtime/prelude/" + file);
  const result: ConvertResult = convertSource(input.startsWith("/") ? input : normalizePath(currentDirectory() + "/" + input), text, options);
  if (output == "") print(result.text.endsWith("\n") ? result.text.slice(0, result.text.length - 1) : result.text);
  else if (!writeText(output, result.text)) { printError(hostError()); exitProcess(1); }
  for (const change of result.changes) printError("convertido: " + change);
  for (const note of result.remaining) printError("pendiente: línea " + numberToString(note.line) + ": " + (note.code == "" ? "" : note.code + ": ") + note.message.split("\n").join("\n  "));
  printError(result.remaining.length == 0 ? "etsc migrate: listo, el resultado pasa --check" : "etsc migrate: " + numberToString(result.remaining.length) + " pendiente(s); revisa el informe");
  exitProcess(result.remaining.length == 0 ? 0 : 1);
}
