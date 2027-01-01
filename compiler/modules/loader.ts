import { catalogArg, catalogVariant, SourceDiagnostic, SourceResult, quoteSource, formatSource, formatDiagnostic } from "../diag/index";
import { normalizePath, pathDirectory } from "estatic:path";
import { progressDetail, canonicalFile, readSnapshot, environment } from "../platform/index";
import { AttributeKind, NodeKind, EdgeRole, nodeKindName, ParserToken, AstNode, AstEdge, ParseResult, copyNode, setDeduceReturnTypes } from "../parser/index";
import { SyntaxCache, CachedSource, FileRecord } from "./syntax-cache";
import { adaptNode, isNodeModule, nodeTarget, nodeNote } from "./node-imports";

export class PathAlias {
  // scope: si no es "", el alias solo vale para los ficheros de esa carpeta
  // (alias internos de una librería instalada: dos librerías pueden usar el
  // mismo nombre sin pisarse ni pisar los del proyecto).
  name: string; target: string; scope: string;
  constructor(name: string, target: string, scope: string = "") { this.name = name; this.target = normalizePath(target); this.scope = scope; }
}
export class LoaderOptions {
  // prelude (#165): módulos cuyos exports ven todos los demás sin import.
  verbose: boolean; roots: string[]; aliases: PathAlias[]; cacheDirectory: string; syntaxKey: string; prelude: string[];
  // Carpeta de las librerías del runtime: "estatic:math" -> <library>/math.ts.
  library: string;
  // Modo con excepciones (#533): el del proyecto y, por carpeta, el de cada dependencia. El
  // código de estatic:* y del preludio nunca lo tiene.
  exceptions: boolean; dependencies: string[]; dependencyExceptions: boolean[];
  // Objetos por referencia (#534): igual, por proyecto y por dependencia.
  refObjects: boolean; dependencyRefObjects: boolean[];
  // --inheritance (#535): herencia entre clases. Igual, por proyecto y por dependencia.
  inheritance: boolean; dependencyInheritance: boolean[];
  // --any y --unknown: valores de los que no se sabe el tipo al compilar (docs/any.md). Igual, por proyecto y por dependencia.
  anyValues: boolean; dependencyAny: boolean[]; unknownValues: boolean; dependencyUnknown: boolean[];
  // --node-imports: los imports de Node ("node:fs") van a su librería (node-imports.ts). También por proyecto o librería.
  nodeImports: boolean; dependencyNodeImports: boolean[];
  // --node: activa además la varianza estilo Node/TypeScript sobre contenedores e interfaces Ref.
  nodeMode: boolean; dependencyNodeMode: boolean[];
  // --infer-returns: el tipo de retorno que falta se deduce. Igual que el de excepciones: el del
  // proyecto y, por carpeta, el de cada dependencia.
  inferReturns: boolean; dependencyInferReturns: boolean[];
  constructor() { this.anyValues = false; this.dependencyAny = []; this.unknownValues = false; this.dependencyUnknown = []; this.inheritance = false; this.dependencyInheritance = []; this.refObjects = false; this.dependencyRefObjects = []; this.nodeImports = false; this.dependencyNodeImports = []; this.nodeMode = false; this.dependencyNodeMode = []; this.inferReturns = false; this.dependencyInferReturns = []; this.exceptions = false; this.dependencies = []; this.dependencyExceptions = []; this.verbose = false; this.roots = []; this.aliases = []; this.cacheDirectory = ""; this.syntaxKey = ""; this.prelude = []; this.library = ""; }
}
export class ModuleRequest {
  specifier: string; node: number; kind: string; typeOnly: boolean; dependency: string;
  constructor(node: constRef<AstNode>, nodeIndex: number) {
    this.specifier = node.get(AttributeKind.Source); this.node = nodeIndex; this.kind = nodeKindName(node.kind);
    this.typeOnly = node.get(AttributeKind.TypeOnly) == "true"; this.dependency = "";
  }
}
export class LoadedFile {
  // El árbol se comparte entre las copias del grafo (rc): para modificarlo, ownModule.
  file: string; cached: rc<CachedSource>; requests: ModuleRequest[]; dependencies: string[]; state: number; cursor: number; owner: number; exceptions: boolean; refObjects: boolean; inheritance: boolean; anyValues: boolean; unknownValues: boolean; nodeMode: boolean;
  constructor(file: string, cached: rc<CachedSource>) {
    this.nodeMode = false; this.anyValues = false; this.unknownValues = false; this.inheritance = false; this.refObjects = false; this.exceptions = false; this.file = file; this.cached = cached; this.requests = []; this.dependencies = []; this.state = 1; this.cursor = 0; this.owner = 0;
    if (cached.result.success) {
      // Only direct program declarations create graph edges. Symbol aliases stay
      // in the syntax arena for the later binder; type-only edges still load.
      for (const edge of cached.result.ast.nodes[cached.result.ast.root].edges) {
        const node: rc<AstNode> = cached.result.ast.nodes[edge.node];
        if (node.kind == NodeKind.ImportDeclaration || node.kind == NodeKind.ExportNamedDeclaration || node.kind == NodeKind.ExportAllDeclaration) {
          let hasSource: boolean = false;
          for (const attr of node.attributes) { if (attr.name == AttributeKind.Source) hasSource = true; }
          if (hasSource) this.requests.push(new ModuleRequest(node, edge.node));
        }
      }
    }
  }
}
export class GeneratedSource {
  id: string; module: number; call: number; generatorModule: number; generator: number; parentId: string; source: string; start: rc<ParserToken>; end: rc<ParserToken>;
  constructor(id: string, module: number, call: number, generatorModule: number, generator: number, parentId: string, source: string, start: rc<ParserToken>, end: rc<ParserToken>) {
    this.id = id; this.module = module; this.call = call; this.generatorModule = generatorModule; this.generator = generator; this.parentId = parentId; this.source = source; this.start = start; this.end = end;
  }
}
export class ModuleGraph {
  owner: number; generatedSources: GeneratedSource[]; entry: string; modules: LoadedFile[]; diagnostics: SourceDiagnostic[]; hits: number; misses: number; writes: number; success: boolean; prelude: string[]; analysisCache: string; analysisKey: string;
  // Carpeta de las librerías del runtime (estatic:*), para el lowering (#450).
  library: string;
  // Ficheros que arrancan con new Worker("…") (#445).
  workers: string[];
  constructor(entry: string) {
    this.workers = []; this.owner = 0; this.analysisCache = ""; this.analysisKey = ""; this.generatedSources = []; this.entry = entry; this.modules = []; this.diagnostics = []; this.hits = 0; this.misses = 0; this.writes = 0; this.success = true; this.prelude = []; this.library = "";
  }
}
// Copia propia del árbol de un módulo. Las copias de un grafo comparten los
// árboles (#344): la fase que vaya a modificarlos toma antes su copia del grafo
// con claimGraph, y cada árbol con ownModule (que lo copia la primera vez).
let lastOwner: number = 0;
export function claimGraph(graph: ref<ModuleGraph>): void { lastOwner = lastOwner + 1; graph.owner = lastOwner; }
export function ownModule(graph: ref<ModuleGraph>, module: number): void {
  if (graph.modules[module].owner == graph.owner) return;
  graph.modules[module].owner = graph.owner;
  const reused: boolean = graph.modules[module].cached.reused;
  graph.modules[module].cached = new CachedSource(graph.modules[module].cached.result, graph.modules[module].cached.record, reused);
}
// Antes de cambiar un nodo del grafo: lo sustituye por una copia propia.
export function ownNode(graph: ref<ModuleGraph>, module: number, id: number): void {
  ownModule(graph, module);
  graph.modules[module].cached.result.ast.nodes[id] = copyNode(graph.modules[module].cached.result.ast.nodes[id]);
}
export function originToken(): rc<ParserToken> { return new ParserToken("", "", 0, 1, 1, 0, 1, 1); }
function hasExtension(file: string): boolean {
  let base: number = 0; let dot: number = -1;
  for (let i: number = 0; i < file.length; i = i + 1) {
    if (file.charAt(i) == "/") { base = i + 1; dot = -1; }
    else if (file.charAt(i) == ".") dot = i;
  }
  return dot > base;
}
function matchOverride(requested: string): string {
  if (overrideFile == "") return "";
  return normalizePath(requested) == overrideFile ? overrideFile : "";
}
function tryFile(path: string): string {
  const direct: string = canonicalFile(path);
  if (direct != "") return direct;
  return matchOverride(path);
}

export function resolveSourceFile(requested: string): string {
  if (hasExtension(requested)) {
    const direct: string = tryFile(requested);
    if (direct != "") return direct;
    // TypeScript NodeNext escribe importaciones relativas con ".js" apuntando a ".ts".
    if (requested.endsWith(".js")) {
      const stem: string = requested.slice(0, requested.length - 3);
      const remapped: string = tryFile(stem + ".ts");
      if (remapped != "") return remapped;
    }
  }
  const ts: string = tryFile(requested + ".ts");
  if (ts != "") return ts;
  const ets: string = tryFile(requested + ".ets");
  if (ets != "") return ets;
  const indexTs: string = tryFile(requested + "/index.ts");
  if (indexTs != "") return indexTs;
  const indexEts: string = tryFile(requested + "/index.ets");
  if (indexEts != "") return indexEts;
  return "";
}
function requestedPath(base: string, specifier: string): string {
  if (specifier == "") return normalizePath(base);
  return normalizePath(specifier.startsWith("/") ? specifier : base + "/" + specifier);
}
export function resolveRequest(file: string, specifier: string, options: LoaderOptions): string {
  if (specifier == "") return "";
  if (specifier.startsWith(".") || specifier.startsWith("/")) return resolveSourceFile(requestedPath(pathDirectory(file), specifier));
  // Librerías del runtime escritas en Estatic: import Math from "estatic:math".
  // Si no está en runtime/lib, una binding de la distribución: runtime/bindings/<nombre>/<nombre>.ts (#215).
  if (specifier.startsWith("estatic:")) {
    if (options.library == "") return "";
    const name: string = specifier.slice(8, specifier.length);
    const library: string = resolveSourceFile(requestedPath(options.library, name)); if (library != "" || name.includes("/")) return library;
    return resolveSourceFile(requestedPath(pathDirectory(options.library), "bindings/" + name + "/" + name));
  }
  let selected: number = -1; let longest: number = -1;
  for (let i: number = 0; i < options.aliases.length; i = i + 1) {
    const name: string = options.aliases[i].name; const scope: string = options.aliases[i].scope;
    if (scope != "" && !file.startsWith(scope + "/")) continue;
    // A igual longitud gana el alias con ámbito (el interno de la librería).
    if ((specifier == name || specifier.startsWith(name + "/")) && (name.length > longest || (name.length == longest && scope != ""))) { selected = i; longest = name.length; }
  }
  if (selected >= 0) {
    const alias: PathAlias = options.aliases[selected];
    const suffix: string = specifier == alias.name ? "" : specifier.slice(alias.name.length + 1, specifier.length);
    return resolveSourceFile(requestedPath(alias.target, suffix));
  }
  for (const root of options.roots) {
    const resolved: string = resolveSourceFile(requestedPath(root, specifier)); if (resolved != "") return resolved;
  }
  return "";
}
// #155: --stdin-file: el contenido del editor sustituye al fichero del disco.
let overrideFile: string = ""; let overrideText: string = "";
export function setSourceOverride(file: string, text: string): void { overrideFile = file == "" ? "" : normalizePath(file); overrideText = text; }
// import v from "./datos.json": un módulo cuyo export default es el JSON, con el tipo de su contenido.
function readData(file: string, text: string, snapshot: string[], graph: ref<ModuleGraph>, cache: ref<SyntaxCache>): LoadedFile {
  let quoted: string = "";
  for (let at: number = 0; at < text.length; at = at + 1) {
    const c: string = text.charAt(at); if (c == "\n") quoted = quoted + "\\n"; else if (c == "\r") quoted = quoted + "\\r"; else if (c == "\"" || c == "\\") quoted = quoted + "\\" + c; else quoted = quoted + c;
  }
  const source: string = "import JSON from \"estatic:json\"; const __data = JSON.parse(\"" + quoted + "\").value(); export default __data;";
  const cached: rc<CachedSource> = cache.getOrParseModule(file, source, snapshot[3]);
  for (const diagnostic of cached.result.diagnostics) graph.diagnostics.push(new SourceDiagnostic("loader", "El fichero no es un JSON válido: " + diagnostic.message, file, originToken()));
  return new LoadedFile(file, cached);
}
export function readModule(file: string, graph: ref<ModuleGraph>, cache: ref<SyntaxCache>): LoadedFile {
    const snapshot: string[] = file != "" && file == overrideFile ? [overrideText, "", "stdin", "stdin"] : readSnapshot(file); const source: string = snapshot[0];
    const error: string = snapshot[1]; if (file.endsWith(".json") && error == "") return readData(file, source, snapshot, graph, cache); const before: string = snapshot[2];
    if (error != "") {
      graph.diagnostics.push(new SourceDiagnostic("loader", error, file, originToken()));
      // No failed I/O or partial read may enter the syntax cache.
      let failed: rc<CachedSource> = new CachedSource(new SourceResult(file, [], new ParseResult(-1, [], []), [], false), new FileRecord(file, "", "", ""), false);
      failed.record.syntax = ""; failed.result.success = false;
      return new LoadedFile(file, failed);
    }
    const after: string = snapshot[3];
    if (before == "" || before != after) {
      graph.diagnostics.push(new SourceDiagnostic("loader", "El archivo cambió durante la lectura; vuelve a intentarlo", file, originToken()));
      let unstable: rc<CachedSource> = new CachedSource(new SourceResult(file, [], new ParseResult(-1, [], []), [], false), new FileRecord(file, "", "", ""), false);
      unstable.record.syntax = ""; unstable.result.success = false; return new LoadedFile(file, unstable);
    }
    const cached: rc<CachedSource> = cache.getOrParseModule(file, source, after);
    for (const diagnostic of cached.result.diagnostics) graph.diagnostics.push(diagnostic);
    return new LoadedFile(file, cached);
  }

function sameStrings(a: constRef<string[]>, b: constRef<string[]>): boolean {
  if (a.length != b.length) return false;
  for (let k: number = 0; k < a.length; k = k + 1) if (a[k] != b[k]) return false;
  return true;
}
// Las llamadas `new Worker(ruta, opciones)` de un módulo que importa la librería (#445).
class WorkerCall {
  module: number; node: number; literal: number; base: string; path: string; file: string; problem: string;
  constructor(module: number, node: number) { this.base = ""; this.path = ""; this.module = module; this.node = node; this.literal = -1; this.file = ""; this.problem = ""; }
}
export function workerLibrary(library: string): string { return library == "" ? "" : canonicalFile(library + "/worker_threads.ts"); }
function childrenOf(node: constRef<AstNode>, role: EdgeRole): number[] { let found: number[] = []; for (const edge of node.edges) if (edge.role == role) found.push(edge.node); return found; }
function optionsProblem(nodes: constRef<rc<AstNode>[]>, options: number): string {
  if (nodes[options].kind != NodeKind.ObjectLiteralExpression) return "E2111: las opciones de un Worker se escriben en la propia llamada: new Worker(ruta, { workerData: … })";
  for (const id of childrenOf(nodes[options], EdgeRole.Properties)) {
    if (nodes[id].kind != NodeKind.ObjectProperty) return "E2111: las opciones de un Worker no admiten ...";
    const key: string = nodes[id].get(AttributeKind.Key); const value: number = childrenOf(nodes[id], EdgeRole.Value)[0];
    if (key == "resourceLimits") {
      if (nodes[value].kind != NodeKind.ObjectLiteralExpression) return "E2111: resourceLimits se escribe en la propia llamada: { stackSizeMb: … }";
      for (const limit of childrenOf(nodes[value], EdgeRole.Properties)) if (nodes[limit].get(AttributeKind.Key) != "stackSizeMb") return "E2111: de resourceLimits solo se admite stackSizeMb";
    } else if (key == "eval") return "E2111: un Worker no admite eval: su código se compila dentro del binario";
    else if (key != "workerData" && key != "name") return "E2111: opción de Worker no admitida: '" + key + "' (se admiten workerData, name y resourceLimits)";
  }
  return "";
}
function workerCalls(graph: constRef<ModuleGraph>, library: string): WorkerCall[] {
  let calls: WorkerCall[] = []; if (library == "") return calls;
  for (let m: number = 0; m < graph.modules.length; m = m + 1) {
    let names: string[] = [];
    for (const request of graph.modules[m].requests) if (request.dependency == library) for (const edge of graph.modules[m].cached.result.ast.nodes[request.node].edges) if (edge.role == EdgeRole.Specifiers) {
      const specifier: rc<AstNode> = graph.modules[m].cached.result.ast.nodes[edge.node];
      if (specifier.get(AttributeKind.Form) == "namespace") names.push(specifier.get(AttributeKind.Local) + ".Worker");
      else if (specifier.get(AttributeKind.Imported) == "Worker") names.push(specifier.get(AttributeKind.Local));
    }
    if (names.length == 0) continue;
    for (let id: number = 0; id < graph.modules[m].cached.result.ast.nodes.length; id = id + 1) {
      const node: rc<AstNode> = graph.modules[m].cached.result.ast.nodes[id]; if (node.kind != NodeKind.NewExpression || !names.includes(node.get(AttributeKind.ClassName))) continue;
      let call: WorkerCall = new WorkerCall(m, id); const args: number[] = childrenOf(node, EdgeRole.Args); if (args.length == 0) continue;
      const first: rc<AstNode> = graph.modules[m].cached.result.ast.nodes[args[0]];
      if (first.kind == NodeKind.IdentifierExpression && first.get(AttributeKind.Name) == "__filename") { call.literal = args[0]; call.file = graph.modules[m].file; }
      else if (first.kind == NodeKind.LiteralExpression && first.get(AttributeKind.LiteralType) == "string") {
        call.literal = args[0]; call.base = graph.modules[m].file; call.path = first.get(AttributeKind.Value);
      } else call.problem = "E2110: la ruta de un Worker tiene que conocerse al compilar\nayuda: escribe un texto literal, como new Worker(\"./tarea.ts\"), o __filename";
      if (call.problem == "" && args.length > 1) call.problem = optionsProblem(graph.modules[m].cached.result.ast.nodes, args[1]);
      calls.push(call);
    }
  }
  return calls;
}
// Aparte, porque mira el disco: el grafo no puede estar prestado mientras tanto.
function resolveWorkers(found: WorkerCall[]): WorkerCall[] {
  let calls: WorkerCall[] = found;
  for (let k: number = 0; k < calls.length; k = k + 1) if (calls[k].problem == "" && calls[k].file == "") {
    const file: string = resolveSourceFile(requestedPath(pathDirectory(calls[k].base), calls[k].path)); calls[k].file = file;
    if (file == "") calls[k].problem = "E2110: No se encuentra el worker '" + calls[k].path + "'\nayuda: la ruta es relativa a este fichero y apunta a un .ts";
  }
  return calls;
}
// Cambia la ruta de cada llamada por su fichero, ya resuelto: el lowering lo busca en graph.workers.
function linkWorkers(graph: ref<ModuleGraph>, calls: constRef<WorkerCall[]>): void {
  if (calls.length == 0) return; claimGraph(graph);
  for (const call of calls) {
    if (call.problem != "") { graph.diagnostics.push(new SourceDiagnostic("resolver", call.problem, graph.modules[call.module].file, graph.modules[call.module].cached.result.ast.nodes[call.node].start)); continue; }
    ownNode(graph, call.module, call.literal); const literal: rc<AstNode> = graph.modules[call.module].cached.result.ast.nodes[call.literal];
    literal.kind = NodeKind.LiteralExpression; literal.attributes = []; literal.attr(AttributeKind.LiteralType, "string"); literal.attr(AttributeKind.Value, workerPrefix() + call.file);
  }
}
// Lo que un módulo exporta como valor: funciones, constantes y lo que reexporta de otros.
function exportedValues(graph: constRef<ModuleGraph>, module: number, seen: number[]): string[] {
  let names: string[] = []; if (seen.includes(module) || graph.modules[module].cached.result.ast.root < 0) return names; let visited: number[] = seen; visited.push(module);
  const nodes: constRef<rc<AstNode>[]> = graph.modules[module].cached.result.ast.nodes; let repeated: string[] = []; let values: string[] = [];
  for (const edge of nodes[graph.modules[module].cached.result.ast.root].edges) if (edge.role == EdgeRole.Statements) {
    const node: rc<AstNode> = nodes[edge.node]; const name: string = node.get(AttributeKind.Name);
    if (node.kind != NodeKind.FunctionDeclaration && node.kind != NodeKind.VariableDeclaration) continue;
    // Una función genérica o con sobrecargas no es un valor.
    if (values.includes(name) || childrenOf(node, EdgeRole.TypeParameters).length > 0) repeated.push(name); values.push(name);
    if (node.get(AttributeKind.Exported) == "true" && name != "") names.push(name);
  }
  for (const edge of nodes[graph.modules[module].cached.result.ast.root].edges) if (edge.role == EdgeRole.Statements) {
    const node: rc<AstNode> = nodes[edge.node]; if (node.kind == NodeKind.ExportDefaultDeclaration) { continue; }
    if (node.kind != NodeKind.ExportNamedDeclaration && node.kind != NodeKind.ExportAllDeclaration) continue;
    let from: string[] = values;
    if (node.get(AttributeKind.Source) != "") {
      from = []; for (const request of graph.modules[module].requests) if (request.node == edge.node) for (let m: number = 0; m < graph.modules.length; m = m + 1) if (graph.modules[m].file == request.dependency) from = exportedValues(graph, m, visited);
      if (node.kind == NodeKind.ExportAllDeclaration) { for (const name of from) if (!names.includes(name)) names.push(name); continue; }
    }
    for (const item of childrenOf(node, EdgeRole.Specifiers)) if (nodes[item].get(AttributeKind.TypeOnly) != "true" && from.includes(nodes[item].get(AttributeKind.Name))) names.push(nodes[item].get(AttributeKind.Alias) == "" ? nodes[item].get(AttributeKind.Name) : nodes[item].get(AttributeKind.Alias));
  }
  let kept: string[] = []; for (const name of names) if (!repeated.includes(name) && !kept.includes(name) && name != "default") kept.push(name); return kept;
}
// import("./x") como valor: el objeto con los exports de x, ahora que se conoce el módulo.
function appendNode(graph: ref<ModuleGraph>, module: number, kind: NodeKind, token: rc<ParserToken>): number {
  const node: rc<AstNode> = new AstNode(kind, token, token); graph.modules[module].cached.result.ast.nodes.push(node); return graph.modules[module].cached.result.ast.nodes.length - 1;
}
function linkImports(graph: ref<ModuleGraph>): void {
  for (let m: number = 0; m < graph.modules.length; m = m + 1) {
    let locals: string[] = []; let names: string[][] = [];
    for (const request of graph.modules[m].requests) for (const item of childrenOf(graph.modules[m].cached.result.ast.nodes[request.node], EdgeRole.Specifiers)) {
      const local: string = graph.modules[m].cached.result.ast.nodes[item].get(AttributeKind.Local); if (!local.startsWith("__import")) continue;
      for (let d: number = 0; d < graph.modules.length; d = d + 1) if (graph.modules[d].file == request.dependency) { locals.push(local); names.push(exportedValues(graph, d, [])); }
    }
    if (locals.length == 0) continue; claimGraph(graph); ownModule(graph, m); const count: number = graph.modules[m].cached.result.ast.nodes.length;
    for (let id: number = 0; id < count; id = id + 1) if (graph.modules[m].cached.result.ast.nodes[id].get(AttributeKind.Form) == "module" && childrenOf(graph.modules[m].cached.result.ast.nodes[id], EdgeRole.Properties).length == 0 && childrenOf(graph.modules[m].cached.result.ast.nodes[id], EdgeRole.Fields).length == 0) {
      const literal: boolean = graph.modules[m].cached.result.ast.nodes[id].kind == NodeKind.ObjectLiteralExpression; ownNode(graph, m, id);
      const owner: rc<AstNode> = graph.modules[m].cached.result.ast.nodes[id]; const local: string = literal ? owner.get(AttributeKind.Underlying) : owner.get(AttributeKind.Name).slice(8, owner.get(AttributeKind.Name).length);
      const at: number = locals.indexOf(local); if (at < 0) continue; const token: rc<ParserToken> = owner.start;
      for (const name of names[at]) {
        const object: number = appendNode(graph, m, NodeKind.IdentifierExpression, token); graph.modules[m].cached.result.ast.nodes[object].attr(AttributeKind.Name, local);
        const member: number = appendNode(graph, m, NodeKind.MemberExpression, token); graph.modules[m].cached.result.ast.nodes[member].attr(AttributeKind.Optional, "false"); graph.modules[m].cached.result.ast.nodes[member].attr(AttributeKind.Member, name);
        graph.modules[m].cached.result.ast.nodes[member].edges.push(new AstEdge(EdgeRole.Object, object));
        const field: number = appendNode(graph, m, literal ? NodeKind.ObjectProperty : NodeKind.InterfaceField, token);
        if (literal) { graph.modules[m].cached.result.ast.nodes[field].attr(AttributeKind.Key, name); graph.modules[m].cached.result.ast.nodes[field].edges.push(new AstEdge(EdgeRole.Value, member)); }
        else { graph.modules[m].cached.result.ast.nodes[field].attr(AttributeKind.Name, name); graph.modules[m].cached.result.ast.nodes[field].attr(AttributeKind.Type, "$typeof$" + local + "." + name); graph.modules[m].cached.result.ast.nodes[field].attr(AttributeKind.Optional, "false"); }
        owner.edges.push(new AstEdge(literal ? EdgeRole.Properties : EdgeRole.Fields, field));
      }
    }
  }
}
function moduleExceptions(file: string, options: constRef<LoaderOptions>, prelude: string[]): boolean {
  // Las fachadas de Node lanzan si lo hace alguien: solo se llega a las que lanzan desde un módulo con excepciones.
  if (options.library != "" && file.startsWith(options.library+"/node/")) { let any: boolean = options.exceptions; for (const on of options.dependencyExceptions) if (on) any = true; return any; }
  if (prelude.includes(file) || (options.library != "" && file.startsWith(options.library+"/"))) return false;
  let mode: boolean = options.exceptions; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = options.dependencyExceptions[at]; length = options.dependencies[at].length; }
  return mode;
}
function moduleRefObjects(file: string, options: constRef<LoaderOptions>, prelude: string[]): boolean {
  if (prelude.includes(file) || (options.library != "" && file.startsWith(options.library+"/"))) return false;
  let mode: boolean = options.refObjects; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = at < options.dependencyRefObjects.length && options.dependencyRefObjects[at]; length = options.dependencies[at].length; }
  return mode;
}
function moduleInheritance(file: string, options: constRef<LoaderOptions>, prelude: string[]): boolean {
  if (prelude.includes(file) || (options.library != "" && file.startsWith(options.library+"/"))) return false;
  let mode: boolean = options.inheritance; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = at < options.dependencyInheritance.length && options.dependencyInheritance[at]; length = options.dependencies[at].length; }
  return mode;
}
function moduleDynamic(file: string, options: constRef<LoaderOptions>, prelude: string[], own: boolean, dependencies: constRef<boolean[]>): boolean {
  if (prelude.includes(file) || (options.library != "" && file.startsWith(options.library+"/"))) return false; let mode: boolean = own; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = at < dependencies.length && dependencies[at]; length = options.dependencies[at].length; }
  return mode;
}
function moduleNodeImports(file: string, options: constRef<LoaderOptions>): boolean {
  if (options.library != "" && file.startsWith(options.library+"/")) return false; let mode: boolean = options.nodeImports; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length && at < options.dependencyNodeImports.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = options.dependencyNodeImports[at]; length = options.dependencies[at].length; }
  return mode;
}
function moduleNodeMode(file: string, options: constRef<LoaderOptions>, prelude: string[]): boolean {
  if (prelude.includes(file) || (options.library != "" && file.startsWith(options.library+"/"))) return false;
  let mode: boolean = options.nodeMode; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = at < options.dependencyNodeMode.length && options.dependencyNodeMode[at]; length = options.dependencies[at].length; }
  return mode;
}
// Lee un módulo y, con --node-imports, ajusta su árbol (la caché guarda el original).
function readAdapted(file: string, graph: ref<ModuleGraph>, cache: ref<SyntaxCache>, options: constRef<LoaderOptions>): LoadedFile {
  const loaded: LoadedFile = readWithMode(file, graph, cache, options); if (file.endsWith(".json") || graph.prelude.includes(file) || !moduleNodeImports(file, options)) return loaded;
  adaptNode(loaded.cached, moduleExceptions(file, options, graph.prelude)); return new LoadedFile(file, loaded.cached);
}
// El modo forma parte de lo que se analiza; sin excepciones ni --ref-objects, la clave es la de siempre.
function exceptionsKey(options: constRef<LoaderOptions>): string {
  let key: string = options.exceptions ? "|exceptions" : ""; for (let at: number = 0; at < options.dependencies.length; at = at + 1) key = key + "|exceptions=" + (options.dependencyExceptions[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.refObjects) key = key + "|ref-objects"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyRefObjects.length; at = at + 1) key = key + "|ref-objects=" + (options.dependencyRefObjects[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.inheritance) key = key + "|inheritance"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyInheritance.length; at = at + 1) key = key + "|inheritance=" + (options.dependencyInheritance[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.anyValues) key = key + "|any"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyAny.length; at = at + 1) key = key + "|any=" + (options.dependencyAny[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.unknownValues) key = key + "|unknown"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyUnknown.length; at = at + 1) key = key + "|unknown=" + (options.dependencyUnknown[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.nodeImports) key = key + "|node-imports"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyNodeImports.length; at = at + 1) key = key + "|node-imports=" + (options.dependencyNodeImports[at] ? "1" : "0") + " " + options.dependencies[at];
  if (options.nodeMode) key = key + "|node"; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyNodeMode.length; at = at + 1) key = key + "|node=" + (options.dependencyNodeMode[at] ? "1" : "0") + " " + options.dependencies[at];
  return key;
}
// ¿Se deducen los tipos de retorno que faltan en este fichero? En estatic:* y en el preludio, nunca.
function moduleInferReturns(file: string, options: constRef<LoaderOptions>): boolean {
  if (options.library != "" && (file.startsWith(options.library+"/") || file.startsWith(pathDirectory(options.library)+"/prelude/") || file.startsWith(pathDirectory(options.library)+"/bindings/"))) return false;
  let mode: boolean = options.inferReturns; let length: number = 0;
  for (let at: number = 0; at < options.dependencies.length; at = at + 1) if (options.dependencies[at].length > length && file.startsWith(options.dependencies[at]+"/")) { mode = options.dependencyInferReturns[at]; length = options.dependencies[at].length; }
  return mode;
}
function inferReturnsKey(options: constRef<LoaderOptions>): string {
  let key: string = options.inferReturns ? "|infer-returns" : ""; for (let at: number = 0; at < options.dependencies.length && at < options.dependencyInferReturns.length; at = at + 1) key = key + "|infer-returns=" + (options.dependencyInferReturns[at] ? "1" : "0") + " " + options.dependencies[at]; return key;
}
// Lee un módulo con el modo que le toca. El modo cambia lo que analiza el parser: forma parte de
// la clave de la caché de sintaxis.
function readWithMode(file: string, graph: ref<ModuleGraph>, cache: ref<SyntaxCache>, options: constRef<LoaderOptions>): LoadedFile {
  const infer: boolean = file != "" && moduleInferReturns(file, options); if (!infer) return readModule(file, graph, cache);
  cache.mode = ":infer-returns"; setDeduceReturnTypes(true);
  const loaded: LoadedFile = readModule(file, graph, cache); setDeduceReturnTypes(false); cache.mode = ""; return loaded;
}
export function workerPrefix(): string { return "estatic:worker:"; }
export class ModuleLoader {
  options: LoaderOptions; cache: SyntaxCache;
  constructor(options: LoaderOptions) { this.options = options; this.cache = new SyntaxCache(options.cacheDirectory, options.syntaxKey); }
  load(entry: string): ModuleGraph {
    let cache: SyntaxCache = this.cache; cache.resetStats(); const canonical: string = resolveSourceFile(normalizePath(entry)); let graph: ModuleGraph = new ModuleGraph(canonical); graph.analysisCache = environment("ESTATIC_NO_ANALYSIS_CACHE") == "1" ? "" : this.options.cacheDirectory; graph.analysisKey = this.options.syntaxKey + exceptionsKey(this.options) + inferReturnsKey(this.options);
    if (canonical == "") {
      graph.diagnostics.push(new SourceDiagnostic("loader", "No se puede resolver el módulo '" + entry + "' (se probaron .ts y .ets)", normalizePath(entry), originToken()));
      graph.success = false; this.cache = cache; return graph;
    }
    if (this.options.verbose) progressDetail("frontend: reading/parsing "+canonical);
    let discovered: LoadedFile[] = [readAdapted(canonical, graph, cache, this.options)]; let stack: number[] = [];
    // Prelude (#165): sus módulos se recorren primero (quedan antes en el orden
    // topológico) y después cada módulo del programa depende de todos ellos.
    let roots: string[] = [];
    for (const file of this.options.prelude) { const preludeFile: string = canonicalFile(normalizePath(file)); if (preludeFile == "") { graph.diagnostics.push(new SourceDiagnostic("loader", "No se encuentra el módulo del prelude '" + file + "'", normalizePath(file), originToken())); continue; } if (!roots.includes(preludeFile) && preludeFile != canonical) roots.push(preludeFile); }
    graph.library = this.options.library;
    for (const file of roots) graph.prelude.push(file);
    roots.push(canonical);
    const threads: string = workerLibrary(this.options.library); let workerStarts: WorkerCall[] = [];
    for (let root: number = 0; true; root = root + 1) {
    // Los ficheros de los workers son raíces añadidas, que a su vez pueden crear otros (#445).
    if (root == roots.length) { workerStarts = resolveWorkers(workerCalls(graph, threads)); for (const call of workerStarts) if (call.problem == "" && !graph.workers.includes(call.file)) { graph.workers.push(call.file); if (!roots.includes(call.file)) roots.push(call.file); } if (root == roots.length) break; }
    const rootFile: string = roots[root];
    let rootIndex: number = -1; for (let i: number = 0; i < discovered.length; i = i + 1) if (discovered[i].file == rootFile) rootIndex = i;
    if (rootIndex < 0) { if (this.options.verbose) progressDetail("frontend: reading/parsing "+rootFile); discovered.push(readAdapted(rootFile, graph, cache, this.options)); rootIndex = discovered.length - 1; }
    if (discovered[rootIndex].state == 2) continue;
    stack.push(rootIndex);
    // An explicit DFS stack handles deep graphs without recursive native calls.
    // Discovery/dedup is separate from grey-node cycle detection.
    while (stack.length > 0) {
      // Por índice: copiar el módulo (con su AST) en cada import costaba segundos (#344).
      const index: number = stack[stack.length - 1];
      if (discovered[index].cursor >= discovered[index].requests.length) {
        discovered[index].state = 2;
        // Un registro que vino de la caché con las mismas dependencias no hay que
        // volver a escribirlo: guardarlo hashea todo su AST (#344).
        if (!discovered[index].cached.reused || discovered[index].cached.metadataChanged || !sameStrings(discovered[index].cached.record.dependencies, discovered[index].dependencies)) {
          discovered[index].cached.record.dependencies = discovered[index].dependencies; cache.save(discovered[index].cached.record);
        }
        if (this.options.refObjects || this.options.dependencies.length > 0) discovered[index].refObjects = moduleRefObjects(discovered[index].file, this.options, graph.prelude);
        if (this.options.inheritance || this.options.dependencies.length > 0) discovered[index].inheritance = moduleInheritance(discovered[index].file, this.options, graph.prelude);
        if (this.options.anyValues || this.options.dependencies.length > 0) discovered[index].anyValues = moduleDynamic(discovered[index].file, this.options, graph.prelude, this.options.anyValues, this.options.dependencyAny);
        if (this.options.unknownValues || this.options.dependencies.length > 0) discovered[index].unknownValues = moduleDynamic(discovered[index].file, this.options, graph.prelude, this.options.unknownValues, this.options.dependencyUnknown);
        if (this.options.exceptions || this.options.dependencies.length > 0) discovered[index].exceptions = moduleExceptions(discovered[index].file, this.options, graph.prelude);
        if (this.options.nodeMode || this.options.dependencies.length > 0) discovered[index].nodeMode = moduleNodeMode(discovered[index].file, this.options, graph.prelude);
        graph.modules.push(discovered[index]); stack.pop();
      } else {
        let request: ModuleRequest = discovered[index].requests[discovered[index].cursor]; discovered[index].cursor = discovered[index].cursor + 1;
        // Deliberately re-probe paths each load: new higher-priority candidates,
        // removals, aliases, roots and symlinks invalidate routes, never syntax.
        const fromNode: boolean = isNodeModule(request.specifier); const nodeMode: boolean = fromNode && moduleNodeImports(discovered[index].file, this.options);
        const wanted: string = nodeMode ? nodeTarget(request.specifier, moduleExceptions(discovered[index].file, this.options, graph.prelude), request.typeOnly) : request.specifier;
        const dependency: string = resolveRequest(discovered[index].file, wanted, this.options);
        const token: rc<ParserToken> = discovered[index].cached.result.ast.nodes[request.node].start;
        if (dependency == "" && nodeMode) {
          const note: string = nodeNote(request.specifier);
          graph.diagnostics.push(new SourceDiagnostic("resolver", "E2112: Estatic no tiene el módulo de Node '" + request.specifier + "'" + (note == "" ? "" : "\nayuda: " + note + catalogVariant("alternativa") + catalogArg("nota", note)) + catalogArg("modulo", request.specifier), discovered[index].file, token));
        } else if (dependency == "") {
          graph.diagnostics.push(new SourceDiagnostic("resolver", "E2101: No se encuentra el módulo '" + request.specifier + "'" + (request.specifier.startsWith(".") ? "\nayuda: la ruta es relativa a este fichero; comprueba el nombre (si no lleva extensión, se prueban .ts y .ets)" : (fromNode ? "\nayuda: es un módulo de Node: compila con --node, o solo con --node-imports (o pon \"compiler\": { \"nodeImports\": true } en estatic.config.json)" + catalogVariant("node") : "\nayuda: los imports sin './' se buscan en las raíces y alias de estatic.config.json" + catalogVariant("raiz"))) + catalogArg("modulo", request.specifier), discovered[index].file, token));
        } else {
          request.dependency = dependency; discovered[index].requests[discovered[index].cursor - 1] = request;
          if (!discovered[index].dependencies.includes(dependency)) discovered[index].dependencies.push(dependency);
          let existing: number = -1;
          for (let i: number = 0; i < discovered.length; i = i + 1) { if (discovered[i].file == dependency) { existing = i; break; } }
          if (existing < 0) { if (this.options.verbose) progressDetail("frontend: reading/parsing "+dependency); discovered.push(readAdapted(dependency, graph, cache, this.options)); stack.push(discovered.length - 1); }
          else if (discovered[existing].state == 1 && !request.typeOnly) {
            let cycle: string[] = []; let started: boolean = false;
            for (const active of stack) {
              if (active == existing) started = true;
              if (started) cycle.push(discovered[active].file);
            }
            cycle.push(dependency);
            graph.diagnostics.push(new SourceDiagnostic("resolver", "Ciclo de imports: " + cycle.join(" -> "), discovered[index].file, token));
          }
        }
      }
    }
    }
    if (graph.prelude.length > 0) for (let m: number = 0; m < graph.modules.length; m = m + 1) {
      if (graph.prelude.includes(graph.modules[m].file)) continue;
      // En su sitio: copiar el módulo (con su AST) y volver a escribirlo costaba dos copias (#344).
      const prelude: string[] = graph.prelude;  // copia pequeña: el bucle no puede prestar graph mientras se escribe
      for (const file of prelude) if (!graph.modules[m].dependencies.includes(file)) graph.modules[m].dependencies.push(file);
    }
    linkWorkers(graph, workerStarts); linkImports(graph);
    graph.hits = cache.hits; graph.misses = cache.misses; graph.writes = cache.writes;
    graph.success = graph.diagnostics.length == 0; this.cache = cache; return graph;
  }
}
export function formatGraph(graph: ModuleGraph): string {
  let parts: string[] = ["{\"entry\":" + quoteSource(graph.entry) + ",\"success\":" + (graph.success ? "true" : "false")
    + ",\"cache\":{\"hits\":" + numberToString(graph.hits) + ",\"misses\":" + numberToString(graph.misses) + ",\"writes\":" + numberToString(graph.writes) + "},\"modules\":["];
  let separator: string = "";
  for (const module of graph.modules) {
    parts.push(separator + "{\"file\":" + quoteSource(module.file) + ",\"hash\":" + quoteSource(module.cached.record.hash)
      + ",\"metadata\":" + quoteSource(module.cached.record.metadata) + ",\"reused\":" + (module.cached.reused ? "true" : "false") + ",\"dependencies\":[");
    let comma: string = "";
    for (const dependency of module.dependencies) { parts.push(comma + quoteSource(dependency)); comma = ","; }
    parts.push("],\"requests\":["); comma = "";
    for (const request of module.requests) {
      parts.push(comma + "{\"specifier\":" + quoteSource(request.specifier) + ",\"kind\":" + quoteSource(request.kind)
        + ",\"typeOnly\":" + (request.typeOnly ? "true" : "false") + ",\"node\":" + numberToString(request.node) + ",\"dependency\":" + quoteSource(request.dependency) + "}"); comma = ",";
    }
    parts.push("],\"source\":" + formatSource(module.cached.result) + "}"); separator = ",";
  }
  parts.push("],\"diagnostics\":["); separator = "";
  for (const diagnostic of graph.diagnostics) {
    parts.push(separator + formatDiagnostic(diagnostic)); separator = ",";
  }
  parts.push("]}"); return parts.join("");
}
