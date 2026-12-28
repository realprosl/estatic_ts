// --node-imports: los imports de Node sin cambiar el código del usuario.
//
// La tabla dice a qué librería estatic:* va cada módulo de Node. Donde el contrato de las dos
// no coincide (en Node lo que falla lanza; en Estatic devuelve Result) hay una fachada con la
// forma de Node en runtime/lib/node/, que solo vale con --exceptions. adaptNode ajusta, en el
// árbol de cada módulo del usuario, lo poco que no puede expresar una librería.
import { AttributeKind, NodeKind, EdgeRole, AstNode, AstAttribute, AstEdge, ParserToken } from "../parser/index";
import { CachedSource } from "./syntax-cache";
import { SourceResult, parseSource } from "../diag/index";

export class NodeLibrary {
  // library: la estatic:* con el mismo nombre ("" si no hay). plain: lo que se importa sin
  // --exceptions. throwing: con --exceptions. note: qué decir si no se puede.
  name: string; library: string; plain: string; throwing: string; note: string;
  constructor(name: string, library: string, plain: string, throwing: string, note: string = "") { this.name = name; this.library = library; this.plain = plain; this.throwing = throwing; this.note = note; }
}
const facade: string = "estatic:node/";
const exceptionsOnly: string = "necesita también --exceptions, porque sus funciones lanzan";
const libraries: NodeLibrary[] = [
  new NodeLibrary("fs", "estatic:fs", "estatic:fs", facade + "fs"),
  new NodeLibrary("fs/promises", "", "estatic:fs", facade + "fs_promises"),
  new NodeLibrary("path", "estatic:path", facade + "path", facade + "path"),
  new NodeLibrary("path/posix", "", facade + "path", facade + "path"),
  new NodeLibrary("process", "estatic:process", facade + "process", facade + "process"),
  new NodeLibrary("child_process", "estatic:child_process", "estatic:child_process", facade + "child_process"),
  new NodeLibrary("os", "", facade + "os", facade + "os"),
  new NodeLibrary("http", "estatic:http", facade + "http", facade + "http"),
  new NodeLibrary("url", "estatic:url", "estatic:url", facade + "url"),
  new NodeLibrary("buffer", "", facade + "buffer", facade + "buffer_throws"),
  new NodeLibrary("timers", "estatic:timers", facade + "timers", facade + "timers"),
  new NodeLibrary("timers/promises", "", facade + "timers_promises", facade + "timers_promises"),
  new NodeLibrary("perf_hooks", "estatic:perf", facade + "perf_hooks", facade + "perf_hooks"),
  new NodeLibrary("zlib", "estatic:zlib", "", facade + "zlib", exceptionsOnly),
  new NodeLibrary("querystring", "", facade + "querystring", facade + "querystring"),
  new NodeLibrary("stream", "estatic:stream", facade + "stream", facade + "stream"),
  new NodeLibrary("stream/web", "estatic:stream", facade + "stream_web", facade + "stream_web"),
  new NodeLibrary("stream/promises", "", facade + "stream_promises", facade + "stream_promises"),
  new NodeLibrary("dns", "estatic:dns", "", facade + "dns", exceptionsOnly),
  new NodeLibrary("dns/promises", "", "", facade + "dns_promises", exceptionsOnly),
  new NodeLibrary("net", "estatic:net", "", facade + "net", exceptionsOnly),
  new NodeLibrary("tls", "estatic:tls", "", facade + "tls", exceptionsOnly),
  new NodeLibrary("worker_threads", "estatic:worker_threads", "estatic:worker_threads", "estatic:worker_threads"),
  new NodeLibrary("events", "estatic:events", "", facade + "events", exceptionsOnly),
  new NodeLibrary("crypto", "estatic:crypto", "", facade + "crypto", exceptionsOnly),
  new NodeLibrary("util", "", "", facade + "util", exceptionsOnly),
  new NodeLibrary("assert", "", "", facade + "assert", exceptionsOnly),
  new NodeLibrary("assert/strict", "", "", facade + "assert", exceptionsOnly),
  new NodeLibrary("readline", "", facade + "readline", facade + "readline"),
  new NodeLibrary("readline/promises", "", facade + "readline_promises", facade + "readline_promises"),
  new NodeLibrary("test", "", "", facade + "test", exceptionsOnly),
];
// Los demás módulos de Node: para reconocerlos aunque se importen sin "node:".
const others: string[] = ["async_hooks","cluster","console","constants","dgram","diagnostics_channel","domain","http2","https","inspector","module","path/win32","punycode","repl","string_decoder","tty","util/types","v8","vm","wasi"];

function plainName(specifier: string): string { return specifier.startsWith("node:") ? specifier.slice(5, specifier.length) : specifier; }
// ¿Es un módulo de Node? "node:fs" y "fs"; "./fs" y "estatic:fs", no.
export function isNodeModule(specifier: string): boolean {
  if (specifier.startsWith("node:")) return true;
  for (const entry of libraries) if (entry.name == specifier) return true;
  return others.includes(specifier);
}
// La librería estatic:* con el nombre del módulo de Node, o "".
export function nodeLibrary(specifier: string): string {
  const name: string = plainName(specifier); for (const entry of libraries) if (entry.name == name) return entry.library;
  return "";
}
// A qué se resuelve con --node-imports, o "" si no hay nada equivalente.
export function nodeTarget(specifier: string, exceptions: boolean, typeOnly: boolean): string {
  const name: string = plainName(specifier); if (typeOnly && name == "net") return facade + "net"; for (const entry of libraries) if (entry.name == name) return exceptions ? entry.throwing : entry.plain;
  return "";
}
export function nodeNote(specifier: string): string {
  const name: string = plainName(specifier); for (const entry of libraries) if (entry.name == name) return entry.note;
  return "";
}

function child(node: constRef<AstNode>, role: EdgeRole): number { for (const edge of node.edges) if (edge.role == role) return edge.node; return -1; }
function setAttribute(node: rc<AstNode>, name: AttributeKind, value: string): void {
  for (let k: number = 0; k < node.attributes.length; k = k + 1) if (node.attributes[k].name == name) { node.attributes[k].value = value; return; }
  node.attr(name, value);
}
// El nodo pasa a ser callee(args), en su sitio.
function becomeCall(node: rc<AstNode>, callee: string, args: number[]): void {
  node.kind = NodeKind.CallExpression; node.attributes = []; node.edges = []; node.attr(AttributeKind.Callee, callee);
  for (const arg of args) node.edges.push(new AstEdge(EdgeRole.Args, arg));
}
const errorFields: string[] = ["code", "errno", "syscall", "path", "status"];
const typeAttributes: AttributeKind[] = [AttributeKind.Type, AttributeKind.TargetType, AttributeKind.ReturnType, AttributeKind.DeclaredType, AttributeKind.TypeArgument, AttributeKind.Underlying];
const members: NodeKind[] = [NodeKind.IdentifierExpression, NodeKind.InterfaceField, NodeKind.InterfaceMethod, NodeKind.ClassField, NodeKind.ClassMethod, NodeKind.ObjectProperty, NodeKind.NamedArgumentExpression, NodeKind.EnumMember];

// ¿Aparece `word` como palabra entera en el texto de un tipo?
function mentions(text: string, word: string): boolean {
  let at: number = text.indexOf(word);
  while (at >= 0) {
    const after: number = at + word.length; const before: number = at > 0 ? text.charCodeAt(at - 1) : 32; const next: number = after < text.length ? text.charCodeAt(after) : 32;
    if (!wordCode(before) && before != 46 && !wordCode(next)) return true;
    at = text.indexOf(word, after);
  }
  return false;
}
function wordCode(code: number): boolean { return code >= 128 || (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code == 95 || code == 36; }

// class Bus extends EventEmitter: no hay herencia; la clase guarda su EventEmitter y tiene sus métodos.
const emitterMembers: string = [
  "class Emitter {",
  "  readonly __emitter: __node_EventEmitter = new __node_EventEmitter();",
  "  on<F>(event: string, fn: F, id: number = 0): void { this.__emitter.on<F>(event, fn, id); }",
  "  addListener<F>(event: string, fn: F, id: number = 0): void { this.__emitter.on<F>(event, fn, id); }",
  "  once<F>(event: string, fn: F, id: number = 0): void { this.__emitter.once<F>(event, fn, id); }",
  "  prependListener<F>(event: string, fn: F, id: number = 0): void { this.__emitter.prependListener<F>(event, fn, id); }",
  "  prependOnceListener<F>(event: string, fn: F, id: number = 0): void { this.__emitter.prependOnceListener<F>(event, fn, id); }",
  "  off<F>(event: string, fn: F, id: number): void { this.__emitter.off<F>(event, fn, id); }",
  "  removeListener<F>(event: string, fn: F, id: number): void { this.__emitter.off<F>(event, fn, id); }",
  "  removeAllListeners(event?: string): void { this.__emitter.removeAllListeners(event); }",
  "  listenerCount(event: string): number { return this.__emitter.listenerCount(event); }",
  "  listeners(event: string): (() => void)[] { return this.__emitter.listeners(event); }",
  "  eventNames(): string[] { return this.__emitter.eventNames(); }",
  "  emit(event: string): boolean { return this.__emitter.emit(event); }",
  "  emit<A>(event: string, a: A): boolean { return this.__emitter.emit<A>(event, a); }",
  "  emit<A, B>(event: string, a: A, b: B): boolean { return this.__emitter.emit<A, B>(event, a, b); }",
  "  emit<A, B, C>(event: string, a: A, b: B, c: C): boolean { return this.__emitter.emit<A, B, C>(event, a, b, c); }",
  "  emit<A, B, C, D>(event: string, a: A, b: B, c: C, d: D): boolean { return this.__emitter.emit<A, B, C, D>(event, a, b, c, d); }",
  "}"
].join("\n");
const strictNames: string[] = ["equal","deepEqual","notEqual","notDeepEqual"]; const strictTargets: string[] = ["strictEqual","deepStrictEqual","notStrictEqual","notDeepStrictEqual"];
const adding: string[] = ["on","once","addListener","prependListener","prependOnceListener"]; const removing: string[] = ["off","removeListener"];

class NodeAdapter {
  source: rc<CachedSource>; count: number; processNames: string[]; envNames: string[]; argvNames: string[]; helpers: string[]; http: boolean;
  emitters: string[]; asserts: string[]; strict: boolean; readline: string;
  constructor(source: rc<CachedSource>) { this.source = source; this.count = source.result.ast.nodes.length; this.processNames = []; this.envNames = []; this.argvNames = []; this.helpers = []; this.http = false; this.emitters = []; this.asserts = []; this.strict = false; this.readline = ""; }
  node(id: number): rc<AstNode> { return this.source.result.ast.nodes[id]; }
  // ¿Declara el módulo algo con ese nombre, en cualquier ámbito? Entonces no es la global de Node.
  declares(name: string): boolean {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id);
      if (n.kind == NodeKind.ImportSpecifier ? n.get(AttributeKind.Local) == name : (!members.includes(n.kind) && n.get(AttributeKind.Name) == name)) return true;
    }
    return false;
  }
  uses(name: string): boolean {
    const genericPrefix: string = name + "<";
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.IdentifierExpression && n.get(AttributeKind.Name) == name) return true;
      if (n.kind == NodeKind.NewExpression) {
        const cls: string = n.get(AttributeKind.ClassName);
        if (cls == name || cls.startsWith(genericPrefix)) return true;
      }
      if (n.kind == NodeKind.CallExpression) {
        const callee: string = n.get(AttributeKind.Callee);
        if (callee == name || callee.startsWith(genericPrefix)) return true;
      }
      for (const attribute of n.attributes) if (typeAttributes.includes(attribute.name) && mentions(attribute.value, name)) return true;
    }
    return false;
  }
  add(kind: NodeKind, token: rc<ParserToken>): number { this.source.result.ast.nodes.push(new AstNode(kind, token, token)); return this.source.result.ast.nodes.length - 1; }
  usesDate(): boolean {
    if (!this.uses("Date")) return false;
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.NewExpression && n.get(AttributeKind.ClassName) == "Date") return true;
      if (n.kind == NodeKind.BinaryExpression && n.get(AttributeKind.Operator) == "instanceof") return true;
      if (n.kind == NodeKind.MemberCallExpression && ["parse", "UTC"].includes(n.get(AttributeKind.Method))) return true;
      for (const attribute of n.attributes) if (typeAttributes.includes(attribute.name) && mentions(attribute.value, "Date")) return true;
    }
    return false;
  }
  inject(specifier: string, imported: string[], locals: string[], form: string): void {
    const root: number = this.source.result.ast.root; const token: rc<ParserToken> = this.node(root).start; const load: number = this.add(NodeKind.ImportDeclaration, token); this.node(load).attr(AttributeKind.Source, specifier);
    for (let k: number = 0; k < imported.length; k = k + 1) {
      const item: number = this.add(NodeKind.ImportSpecifier, token); this.node(item).attr(AttributeKind.Imported, imported[k]); this.node(item).attr(AttributeKind.Local, locals[k]); this.node(item).attr(AttributeKind.Form, form);
      this.node(load).edges.push(new AstEdge(EdgeRole.Specifiers, item));
    }
    this.node(root).edges.push(new AstEdge(EdgeRole.Statements, load));
  }
  helper(name: string): string { if (!this.helpers.includes(name)) this.helpers.push(name); return "__node_" + name; }
  // import fs from "node:fs" es el módulo entero, como import * as fs.
  imports(): void {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const load: rc<AstNode> = this.node(id); if (load.kind != NodeKind.ImportDeclaration || !isNodeModule(load.get(AttributeKind.Source))) continue;
      if (plainName(load.get(AttributeKind.Source)) == "http") this.http = true;
      const module: string = plainName(load.get(AttributeKind.Source)); const isProcess: boolean = module == "process"; if (module.startsWith("readline")) this.readline = module;
      for (const edge of load.edges) if (edge.role == EdgeRole.Specifiers) {
        const item: rc<AstNode> = this.node(edge.node); const imported: string = item.get(AttributeKind.Imported); const local: string = item.get(AttributeKind.Local);
        if (module == "events") { if (imported == "default") { setAttribute(item, AttributeKind.Imported, "EventEmitter"); setAttribute(item, AttributeKind.Form, "named"); } if (item.get(AttributeKind.Imported) == "EventEmitter") this.emitters.push(local); continue; }
        if (module == "assert" || module == "assert/strict") {
          if (module == "assert/strict") this.strict = true;
          if (imported == "default" || imported == "*" || imported == "strict") { this.asserts.push(local); if (imported == "strict") { this.strict = true; setAttribute(item, AttributeKind.Imported, "default"); } }
          else if (module == "assert/strict" && strictNames.includes(imported)) setAttribute(item, AttributeKind.Imported, strictTargets[strictNames.indexOf(imported)]);
        }
        if (item.get(AttributeKind.Imported) == "default") { setAttribute(item, AttributeKind.Imported, "*"); setAttribute(item, AttributeKind.Form, "namespace"); }
        if (isProcess && (imported == "default" || imported == "*")) this.processNames.push(local);
        if (isProcess && imported == "env") this.envNames.push(local); if (isProcess && imported == "argv") this.argvNames.push(local);
      }
    }
  }
  member(id: number, names: string[], direct: string[], field: string): boolean {
    if (id < 0) return false; const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.IdentifierExpression) return direct.includes(n.get(AttributeKind.Name));
    if (n.kind != NodeKind.MemberExpression || n.get(AttributeKind.Member) != field) return false;
    const object: rc<AstNode> = this.node(child(n, EdgeRole.Object)); return object.kind == NodeKind.IdentifierExpression && names.includes(object.get(AttributeKind.Name));
  }
  isUndefined(id: number): boolean { if (id < 0) return false; const n: rc<AstNode> = this.node(id); return n.get(AttributeKind.Name) == "undefined" || n.get(AttributeKind.Name) == "null" || n.get(AttributeKind.LiteralType) == "undefined" || n.get(AttributeKind.LiteralType) == "null"; }
  // Los nodos de los que se pregunta si existen: x ?? y, x || y, !x, x === undefined, if (x)…
  questioned(): number[] {
    let asked: number[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); const operator: string = n.get(AttributeKind.Operator); const condition: number = child(n, EdgeRole.Condition); if (condition >= 0) asked.push(condition);
      if (n.kind == NodeKind.UnaryExpression && (operator == "!" || operator == "value!")) asked.push(child(n, EdgeRole.Operand));
      if (n.kind != NodeKind.BinaryExpression) continue; const left: number = child(n, EdgeRole.Left); const right: number = child(n, EdgeRole.Right);
      if (operator == "??" || operator == "||" || operator == "&&") asked.push(left); if (operator == "&&") asked.push(right);
      if (["==", "!=", "===", "!=="].includes(operator)) { if (this.isUndefined(right)) asked.push(left); if (this.isUndefined(left)) asked.push(right); }
    }
    return asked;
  }
  // Lo que solo se imprime sale tal cual, también si falta: console.log(x), `${x}`. Una variable cuenta si
  // no se usa para nada más: ahí hace falta un string.
  printed(asked: ref<number[]>): void {
    let shown: number[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); const log: boolean = n.kind == NodeKind.MemberCallExpression && this.isName(child(n, EdgeRole.Object), "console");
      if (log || n.kind == NodeKind.TemplateLiteralExpression) for (const edge of n.edges) if (edge.role == EdgeRole.Args || edge.role == EdgeRole.Expressions) shown.push(edge.node);
    }
    for (const id of shown) {
      if (this.node(id).kind != NodeKind.IdentifierExpression) { if (this.node(id).kind == NodeKind.IndexExpression) asked.push(id); continue; }
      let only: boolean = true; for (let at: number = 0; at < this.count; at = at + 1) if (this.isName(at, this.node(id).get(AttributeKind.Name)) && !shown.includes(at)) only = false; if (only) asked.push(id);
    }
  }
  // process.env.X es string | undefined; process.argv[2] también, si el código pregunta si existe.
  processAccess(): void {
    if (this.processNames.length == 0 && this.envNames.length == 0 && this.argvNames.length == 0) return;
    let asked: number[] = this.questioned(); this.printed(asked); let names: string[] = []; for (const id of asked) if (this.node(id).kind == NodeKind.IdentifierExpression) names.push(this.node(id).get(AttributeKind.Name));
    for (let id: number = 0; id < this.count; id = id + 1) { const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.VariableDeclaration && n.get(AttributeKind.DeclaredType) == "" && n.get(AttributeKind.Type) == "" && names.includes(n.get(AttributeKind.Name))) { const value: number = child(n, EdgeRole.Initializer); if (value >= 0) asked.push(value); } }
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id);
      if (n.kind == NodeKind.VariableDeclaration && child(n, EdgeRole.ObjectBindings) >= 0 && this.member(child(n, EdgeRole.Initializer), this.processNames, this.envNames, "env")) { this.bindings(id); continue; }
      if (n.kind == NodeKind.VariableDeclaration && child(n, EdgeRole.ArrayBindings) >= 0 && this.member(child(n, EdgeRole.Initializer), this.processNames, this.argvNames, "argv")) { this.argumentBindings(id, names); continue; }
      if (n.kind == NodeKind.AssignmentExpression) {
        const target: number = child(n, EdgeRole.Target); const value: number = child(n, EdgeRole.Value); const place: rc<AstNode> = this.node(target);
        if (this.member(target, this.processNames, [], "exitCode")) { becomeCall(n, this.helper("setExitCode"), [value]); continue; }
        if ((place.kind == NodeKind.MemberExpression || place.kind == NodeKind.IndexExpression) && this.member(child(place, EdgeRole.Object), this.processNames, this.envNames, "env")) becomeCall(n, this.helper("setEnv"), [this.key(target), value]);
      } else if (n.kind == NodeKind.DeleteStatement) {
        const target: number = child(n, EdgeRole.Target); if (this.node(target).kind != NodeKind.IndexExpression || !this.member(child(this.node(target), EdgeRole.Object), this.processNames, this.envNames, "env")) continue;
        const key: number = this.key(target); becomeCall(this.node(target), this.helper("unsetEnv"), [key]); n.kind = NodeKind.ExpressionStatement; n.edges = [new AstEdge(EdgeRole.Expression, target)];
      }
    }
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.MemberExpression && n.kind != NodeKind.IndexExpression) continue; const object: number = child(n, EdgeRole.Object);
      if (this.member(object, this.processNames, this.envNames, "env")) becomeCall(n, this.helper("env"), [this.key(id)]);
      else if (n.kind == NodeKind.IndexExpression && asked.includes(id) && this.member(object, this.processNames, this.argvNames, "argv")) becomeCall(n, this.helper("argument"), [child(n, EdgeRole.Index)]);
    }
  }
  // const [, , file, mode = "r"] = process.argv: una variable por cada uno. Si el código pregunta si está, es string | undefined.
  argumentBindings(id: number, asked: string[]): void {
    const declaration: rc<AstNode> = this.node(id); let made: number[] = []; let unused: number[] = []; let position: number = 0;
    for (const edge of declaration.edges) if (edge.role == EdgeRole.ArrayBindings) {
      const binding: rc<AstNode> = this.node(edge.node); const token: rc<ParserToken> = binding.start; const name: string = binding.get(AttributeKind.Name); const fallback: number = child(binding, EdgeRole.DefaultValue); const at: number = position; position = position + 1; unused.push(edge.node); if (name.startsWith("__hole")) continue;
      const index: number = this.add(NodeKind.LiteralExpression, token); this.node(index).attr(AttributeKind.LiteralType, "number"); this.node(index).attr(AttributeKind.Value, numberToString(at)); this.node(index).attr(AttributeKind.Raw, numberToString(at));
      let value: number = this.add(NodeKind.CallExpression, token); becomeCall(this.node(value), this.helper(fallback >= 0 || asked.includes(name) ? "argument" : "neededArgument"), [index]);
      if (fallback >= 0) { const either: number = this.add(NodeKind.BinaryExpression, token); this.node(either).attr(AttributeKind.Operator, "??"); this.node(either).edges = [new AstEdge(EdgeRole.Left, value), new AstEdge(EdgeRole.Right, fallback)]; value = either; }
      made.push(this.variable(id, name, value, token));
    }
    if (made.length > 0) this.split(id, made, unused);
  }
  variable(like: number, name: string, value: number, token: rc<ParserToken>): number {
    const made: number = this.add(NodeKind.VariableDeclaration, token); for (const attribute of this.node(like).attributes) if (attribute.name == AttributeKind.Mutable || attribute.name == AttributeKind.Exported) this.node(made).attr(attribute.name, attribute.value);
    this.node(made).attr(AttributeKind.Name, name); this.node(made).edges = [new AstEdge(EdgeRole.Initializer, value)]; return made;
  }
  // const { HOME, PORT = "80" } = process.env: una variable por cada una.
  bindings(id: number): void {
    const declaration: rc<AstNode> = this.node(id); let made: number[] = [];
    for (const edge of declaration.edges) if (edge.role == EdgeRole.ObjectBindings) {
      const binding: rc<AstNode> = this.node(edge.node); const token: rc<ParserToken> = binding.start; const fallback: number = child(binding, EdgeRole.DefaultValue);
      const literal: number = this.add(NodeKind.LiteralExpression, token); this.node(literal).attr(AttributeKind.LiteralType, "string"); this.node(literal).attr(AttributeKind.Value, binding.get(AttributeKind.Property));
      let value: number = this.add(NodeKind.CallExpression, token); becomeCall(this.node(value), this.helper("env"), [literal]);
      if (fallback >= 0) { const either: number = this.add(NodeKind.BinaryExpression, token); this.node(either).attr(AttributeKind.Operator, "??"); this.node(either).edges = [new AstEdge(EdgeRole.Left, value), new AstEdge(EdgeRole.Right, fallback)]; value = either; }
      const variable: number = this.add(NodeKind.VariableDeclaration, token); for (const attribute of declaration.attributes) if (attribute.name == AttributeKind.Mutable || attribute.name == AttributeKind.Exported) this.node(variable).attr(attribute.name, attribute.value); this.node(variable).attr(AttributeKind.Name, binding.get(AttributeKind.Name)); this.node(variable).edges = [new AstEdge(EdgeRole.Initializer, value)]; made.push(variable);
    }
    let unused: number[] = []; for (const edge of declaration.edges) if (edge.role == EdgeRole.ObjectBindings) unused.push(edge.node); if (made.length > 0) this.split(id, made, unused);
  }
  // La primera ocupa el nodo de la declaración: así no queda una declaración suelta fuera del árbol.
  split(id: number, made: number[], unused: number[]): void {
    const declaration: rc<AstNode> = this.node(id); for (const old of unused) { const binding: rc<AstNode> = this.node(old); binding.kind = NodeKind.LiteralExpression; binding.attributes = []; binding.edges = []; }
    const first: rc<AstNode> = this.node(made[0]); declaration.attributes = first.attributes; declaration.edges = first.edges; first.kind = NodeKind.LiteralExpression; first.attributes = []; first.edges = []; made[0] = id;
    this.replaceStatement(id, made);
  }
  replaceStatement(id: number, made: number[]): void {
    for (let owner: number = 0; owner < this.count; owner = owner + 1) {
      let edges: AstEdge[] = []; let found: boolean = false; for (const edge of this.node(owner).edges) if (edge.node == id) { found = true; for (const variable of made) edges.push(new AstEdge(edge.role, variable)); } else edges.push(edge);
      if (found) this.node(owner).edges = edges;
    }
  }
  // req.headers.host es req.headers["host"].
  requestHeaders(): void {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.MemberExpression) continue; const headers: rc<AstNode> = this.node(child(n, EdgeRole.Object)); const name: string = n.get(AttributeKind.Member);
      if (headers.kind != NodeKind.MemberExpression || headers.get(AttributeKind.Member) != "headers" || name == "size") continue; const request: number = child(headers, EdgeRole.Object); if (!this.isName(request, "req") && !this.isName(request, "request")) continue;
      const key: number = this.key(id); n.kind = NodeKind.IndexExpression; n.attributes = []; n.edges.push(new AstEdge(EdgeRole.Index, key));
    }
  }
  // proceso.stdout.on("data", (x) => …): el trozo es un string, y el código de "close" y "exit", un number.
  streams(): void {
    let children: string[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) { const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.VariableDeclaration || child(n, EdgeRole.Initializer) < 0) continue; const value: rc<AstNode> = this.node(child(n, EdgeRole.Initializer)); if (value.get(AttributeKind.Callee) == "spawn" || (value.kind == NodeKind.MemberCallExpression && value.get(AttributeKind.Method) == "spawn")) children.push(n.get(AttributeKind.Name)); }
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.MemberCallExpression || n.get(AttributeKind.Method) != "on") continue; let args: number[] = []; for (const edge of n.edges) if (edge.role == EdgeRole.Args) args.push(edge.node); if (args.length != 2) continue;
      const event: string = this.node(args[0]).get(AttributeKind.Value); const object: rc<AstNode> = this.node(child(n, EdgeRole.Object)); let wanted: string = "";
      if (event == "data" && object.kind == NodeKind.MemberExpression && ["stdin", "stdout", "stderr"].includes(object.get(AttributeKind.Member))) wanted = "string";
      if ((event == "close" || event == "exit") && object.kind == NodeKind.IdentifierExpression && children.includes(object.get(AttributeKind.Name))) wanted = "number";
      const parameter: number = child(this.node(args[1]), EdgeRole.Params); if (wanted != "" && parameter >= 0 && this.node(parameter).get(AttributeKind.Type) == "") setAttribute(this.node(parameter), AttributeKind.Type, wanted);
    }
  }
  // El nombre de env.X o env["X"], como expresión.
  key(id: number): number {
    const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.IndexExpression) return child(n, EdgeRole.Index);
    const literal: number = this.add(NodeKind.LiteralExpression, n.end); this.node(literal).attr(AttributeKind.LiteralType, "string"); this.node(literal).attr(AttributeKind.Value, n.get(AttributeKind.Member)); return literal;
  }
  // NodeJS.ErrnoException, y el .code de lo que recibe un catch.
  errors(): void {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id);
      if (n.kind == NodeKind.AsExpression && n.get(AttributeKind.TargetType) == "NodeJS.ErrnoException") { becomeCall(n, this.helper("errno"), [child(n, EdgeRole.Expression)]); continue; }
      for (let k: number = 0; k < n.attributes.length; k = k + 1) if (typeAttributes.includes(n.attributes[k].name) && n.attributes[k].value.includes("NodeJS.ErrnoException")) n.attributes[k].value = n.attributes[k].value.split("NodeJS.ErrnoException").join(this.helper("NodeError"));
    }
    for (let id: number = 0; id < this.count; id = id + 1) if (this.node(id).kind == NodeKind.TryStatement) this.handler(child(this.node(id), EdgeRole.Handler));
  }
  handler(block: number): void {
    if (block < 0) return; let name: string = "";
    for (const edge of this.node(block).edges) if (this.node(edge.node).kind == NodeKind.VariableDeclaration) { const value: number = child(this.node(edge.node), EdgeRole.Initializer); if (value >= 0 && this.node(value).get(AttributeKind.Form) == "caught") name = this.node(edge.node).get(AttributeKind.Name); }
    if (name == "") return; let stack: number[] = [block]; let fields: number[] = []; let presence: number[] = []; let narrowed: boolean = false;
    while (stack.length > 0) {
      const id: number = stack[stack.length - 1]; stack.pop(); const n: rc<AstNode> = this.node(id); for (const edge of n.edges) stack.push(edge.node);
      if (n.kind == NodeKind.MemberExpression && errorFields.includes(n.get(AttributeKind.Member))) {
        const object: number = child(n, EdgeRole.Object); const holder: rc<AstNode> = this.node(object);
        if (this.isName(object, name)) fields.push(object); else if (holder.kind == NodeKind.AsExpression && holder.get(AttributeKind.TargetType) == "any" && this.isName(child(holder, EdgeRole.Expression), name)) fields.push(object);
      }
      if (n.kind != NodeKind.BinaryExpression) continue; const right: number = child(n, EdgeRole.Right);
      if (n.get(AttributeKind.Operator) == "instanceof" && this.isName(child(n, EdgeRole.Left), name) && this.node(right).get(AttributeKind.Name) != "Error") narrowed = true;
      if (n.get(AttributeKind.Operator) == "in" && this.isName(right, name) && errorFields.includes(this.node(child(n, EdgeRole.Left)).get(AttributeKind.Value))) presence.push(id);
    }
    // Con un instanceof de otra clase, e.code puede ser un campo de esa clase: no se toca.
    if (!narrowed) for (const id of fields) {
      const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.AsExpression) { becomeCall(n, this.helper("errno"), [child(n, EdgeRole.Expression)]); continue; }
      const caught: number = this.add(NodeKind.IdentifierExpression, n.start); this.node(caught).attr(AttributeKind.Name, name); becomeCall(n, this.helper("errno"), [caught]);
    }
    for (const id of presence) becomeCall(this.node(id), this.helper("hasField"), [child(this.node(id), EdgeRole.Right), child(this.node(id), EdgeRole.Left)]);
  }
  isName(id: number, name: string): boolean { return id >= 0 && this.node(id).kind == NodeKind.IdentifierExpression && this.node(id).get(AttributeKind.Name) == name; }
  // JSON.parse(texto) as T pide un T, y JSON.stringify(x, null, 2) no tiene replacer.
  json(): void {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id);
      if (n.kind == NodeKind.AsExpression) { const call: rc<AstNode> = this.node(child(n, EdgeRole.Expression)); const target: string = n.get(AttributeKind.TargetType); if (this.jsonCall(call, "parse") && call.get(AttributeKind.TypeArgument) == "" && target != "any" && target != "unknown") call.attr(AttributeKind.TypeArgument, target); }
      if (!this.jsonCall(n, "stringify")) continue; let place: number = 0;
      for (const edge of n.edges) if (edge.role == EdgeRole.Args) { place = place + 1; const arg: rc<AstNode> = this.node(edge.node); if (place == 2 && this.isUndefined(edge.node)) { arg.kind = NodeKind.IdentifierExpression; arg.attributes = []; arg.attr(AttributeKind.Name, "undefined"); } }
    }
  }
  jsonCall(n: constRef<AstNode>, method: string): boolean { return n.kind == NodeKind.MemberCallExpression && n.get(AttributeKind.Method) == method && this.isName(child(n, EdgeRole.Object), "JSON"); }
  args(id: number): number[] { let all: number[] = []; for (const edge of this.node(id).edges) if (edge.role == EdgeRole.Args) all.push(edge.node); return all; }
  // assert(x) es assert.ok(x); con assert/strict, equal es strictEqual.
  assertions(): void {
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.MemberCallExpression && this.strict && strictNames.includes(n.get(AttributeKind.Method))) { const object: rc<AstNode> = this.node(child(n, EdgeRole.Object)); if (object.kind == NodeKind.IdentifierExpression && this.asserts.includes(object.get(AttributeKind.Name))) setAttribute(n, AttributeKind.Method, strictTargets[strictNames.indexOf(n.get(AttributeKind.Method))]); }
      if (n.kind != NodeKind.CallExpression || !this.asserts.includes(n.get(AttributeKind.Callee))) continue;
      const given: number[] = this.args(id); const name: number = this.add(NodeKind.IdentifierExpression, n.start); this.node(name).attr(AttributeKind.Name, n.get(AttributeKind.Callee));
      n.kind = NodeKind.MemberCallExpression; n.attributes = []; n.attr(AttributeKind.Optional, "false"); n.attr(AttributeKind.Method, "ok"); n.edges = [new AstEdge(EdgeRole.Object, name)]; for (const value of given) n.edges.push(new AstEdge(EdgeRole.Args, value));
    }
  }
  // EventEmitter: el <Eventos> da tipo a los oyentes que no lo escriben, off quita la función que se
  // guardó en una constante, y una clase que lo extiende lleva uno dentro.
  events(): void {
    let shapes: string[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) for (let k: number = 0; k < this.node(id).attributes.length; k = k + 1) {
      const text: string = this.node(id).attributes[k].value; if (this.node(id).attributes[k].name == AttributeKind.Name) continue;
      for (const local of this.emitters) if (text.startsWith(local + "<") && text.endsWith(">")) { shapes.push(text.slice(local.length + 1, text.length - 1).trim()); this.node(id).attributes[k].value = local; }
    }
    let removed: string[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind == NodeKind.ClassDeclaration && this.emitters.includes(n.get(AttributeKind.Extends))) this.emitterClass(id);
      if (n.kind != NodeKind.MemberCallExpression) continue; const given: number[] = this.args(id); if (given.length != 2) continue;
      if (adding.includes(n.get(AttributeKind.Method))) this.listener(this.node(given[0]).get(AttributeKind.Value), given[1], shapes);
      if (removing.includes(n.get(AttributeKind.Method)) && this.node(given[1]).kind == NodeKind.IdentifierExpression && !removed.includes(this.node(given[1]).get(AttributeKind.Name))) removed.push(this.node(given[1]).get(AttributeKind.Name));
    }
    let known: string[] = []; for (const name of removed) if (this.identify(name)) known.push(name);
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.MemberCallExpression || !(adding.includes(n.get(AttributeKind.Method)) || removing.includes(n.get(AttributeKind.Method)))) continue;
      const given: number[] = this.args(id); if (given.length != 2 || this.node(given[1]).kind != NodeKind.IdentifierExpression || !known.includes(this.node(given[1]).get(AttributeKind.Name))) continue;
      const mark: number = this.add(NodeKind.IdentifierExpression, n.start); this.node(mark).attr(AttributeKind.Name, "__listener_" + this.node(given[1]).get(AttributeKind.Name)); n.edges.push(new AstEdge(EdgeRole.Args, mark));
    }
  }
  // e.on("dato", (n) => …) con EventEmitter<{ dato: [number] }>.
  listener(event: string, fn: number, shapes: string[]): void {
    if (this.node(fn).kind != NodeKind.ArrowFunctionExpression) return; let found: string = "";
    for (let id: number = 0; id < this.count; id = id + 1) if (this.node(id).kind == NodeKind.InterfaceDeclaration && shapes.includes(this.node(id).get(AttributeKind.Name))) for (const edge of this.node(id).edges) if (edge.role == EdgeRole.Fields && this.node(edge.node).get(AttributeKind.Name) == event) found = this.node(edge.node).get(AttributeKind.Type);
    if (!found.startsWith("[")) return; let types: string[] = []; let depth: number = 0; let from: number = 1;
    for (let at: number = 1; at < found.length; at = at + 1) { const c: string = found.charAt(at); if ("<([{".includes(c)) depth = depth + 1; if ((c == "," && depth == 0) || at == found.length - 1) { types.push(found.slice(from, at).trim()); from = at + 1; } else if (">)]}".includes(c) && found.charAt(at - 1) != "=") depth = depth - 1; }
    let position: number = 0; for (const edge of this.node(fn).edges) if (edge.role == EdgeRole.Params) {
      let written: string = position < types.length ? types[position] : ""; const colon: number = written.indexOf(":"); if (colon > 0 && wordCode(written.charCodeAt(colon - 1))) { let label: boolean = true; for (let at: number = 0; at < colon; at = at + 1) if (!wordCode(written.charCodeAt(at))) label = false; if (label) written = written.slice(colon + 1, written.length).trim(); }
      if (written != "" && this.node(edge.node).get(AttributeKind.Type) == "") setAttribute(this.node(edge.node), AttributeKind.Type, written); position = position + 1;
    }
  }
  // Junto a la función que se pasa a off, una constante con su identidad. false si no se declara una sola vez aquí.
  identify(name: string): boolean {
    let at: number = -1; let count: number = 0;
    for (let id: number = 0; id < this.count; id = id + 1) { const n: rc<AstNode> = this.node(id); if (n.get(AttributeKind.Name) != name || members.includes(n.kind)) continue; count = count + 1; if (n.kind == NodeKind.FunctionDeclaration || (n.kind == NodeKind.VariableDeclaration && n.get(AttributeKind.Mutable) != "true")) at = id; }
    if (at < 0 || count != 1) return false; const token: rc<ParserToken> = this.node(at).start; const value: number = this.add(NodeKind.CallExpression, token); becomeCall(this.node(value), this.helper("__identity"), []);
    const mark: number = this.add(NodeKind.VariableDeclaration, token); this.node(mark).attr(AttributeKind.Mutable, "false"); this.node(mark).attr(AttributeKind.Name, "__listener_" + name); this.node(mark).edges = [new AstEdge(EdgeRole.Initializer, value)];
    if (this.node(at).kind == NodeKind.VariableDeclaration) { this.replaceStatement(at, [at, mark]); return true; }
    // Una función se puede usar antes de su línea: su identidad va al principio del bloque.
    for (let owner: number = 0; owner < this.count; owner = owner + 1) for (const edge of this.node(owner).edges) if (edge.node == at) { let edges: AstEdge[] = [new AstEdge(edge.role, mark)]; for (const kept of this.node(owner).edges) edges.push(kept); this.node(owner).edges = edges; return true; }
    return false;
  }
  emitterClass(id: number): void {
    const owner: rc<AstNode> = this.node(id); let kept: AstEdge[] = owner.edges; const extra: SourceResult = parseSource(emitterMembers); if (!extra.success) return; this.helper("EventEmitter");
    let attributes: AstAttribute[] = []; for (const attribute of owner.attributes) if (attribute.name != AttributeKind.Extends) attributes.push(attribute); owner.attributes = attributes;
    let own: string[] = []; for (const edge of owner.edges) if (edge.role == EdgeRole.Methods) own.push(this.node(edge.node).get(AttributeKind.Name));
    const from: number = this.source.result.ast.nodes.length; let shape: number = -1;
    for (const part of extra.ast.nodes) { const copy: rc<AstNode> = new AstNode(part.kind, owner.start, owner.start); copy.attributes = part.attributes; let edges: AstEdge[] = []; for (const edge of part.edges) edges.push(new AstEdge(edge.role, edge.node + from)); copy.edges = edges; if (part.kind == NodeKind.ClassDeclaration) shape = this.source.result.ast.nodes.length; this.source.result.ast.nodes.push(copy); }
    if (shape < 0) return; for (const edge of this.node(shape).edges) if (edge.role == EdgeRole.Fields || (edge.role == EdgeRole.Methods && !own.includes(this.node(edge.node).get(AttributeKind.Name)))) kept.push(edge); owner.edges = kept;
    // super() no tiene a quién llamar.
    for (let at: number = 0; at < this.count; at = at + 1) { const n: rc<AstNode> = this.node(at); if (n.kind == NodeKind.ExpressionStatement && this.within(at, id)) { const call: rc<AstNode> = this.node(child(n, EdgeRole.Expression)); if (call.kind == NodeKind.CallExpression && call.get(AttributeKind.Callee) == "super") { n.kind = NodeKind.BlockStatement; n.attributes = []; n.edges = []; } } }
  }
  within(id: number, owner: number): boolean { let pending: number[] = [owner]; for (let at: number = 0; at < pending.length; at = at + 1) { if (pending[at] == id) return true; for (const edge of this.node(pending[at]).edges) pending.push(edge.node); } return false; }
  // for await (const linea of rl), con rl de createInterface.
  lines(): void {
    let names: string[] = [];
    for (let id: number = 0; id < this.count; id = id + 1) { const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.VariableDeclaration || child(n, EdgeRole.Initializer) < 0) continue; if (this.opens(child(n, EdgeRole.Initializer))) names.push(n.get(AttributeKind.Name)); }
    for (let id: number = 0; id < this.count; id = id + 1) {
      const n: rc<AstNode> = this.node(id); if (n.kind != NodeKind.ForOfStatement || n.get(AttributeKind.Await) != "true") continue; const source: number = child(n, EdgeRole.Iterable); const value: rc<AstNode> = this.node(source);
      if (!(value.kind == NodeKind.IdentifierExpression && names.includes(value.get(AttributeKind.Name))) && !this.opens(source)) continue;
      const call: number = this.add(NodeKind.CallExpression, value.start); becomeCall(this.node(call), this.helper("__lines"), [source]); for (let k: number = 0; k < n.edges.length; k = k + 1) if (n.edges[k].role == EdgeRole.Iterable) n.edges[k] = new AstEdge(EdgeRole.Iterable, call);
    }
  }
  opens(id: number): boolean { const n: rc<AstNode> = this.node(id); return n.get(AttributeKind.Callee) == "createInterface" || (n.kind == NodeKind.MemberCallExpression && n.get(AttributeKind.Method) == "createInterface"); }
  // Las globales que en Node no se importan: viven en estatic:* (o su fachada con excepciones)
  // y solo se inyectan cuando el módulo las usa sin declararlas.
  injectUsed(specifier: string, names: string[]): void {
    let imported: string[] = [];
    for (const name of names) if (this.uses(name) && !this.declares(name)) imported.push(name);
    if (imported.length > 0) this.inject(specifier, imported, imported, "named");
  }
  globals(exceptions: boolean): void {
    if (this.uses("JSON") && !this.declares("JSON")) {
      this.json(); if (exceptions) this.inject(facade + "json", ["JSON"], ["JSON"], "named"); else this.inject("estatic:json", ["default"], ["JSON"], "default");
    }
    if (this.uses("process") && !this.declares("process")) { this.processNames.push("process"); this.inject("node:process", ["*"], ["process"], "namespace"); }
    // Date.now() suelto sigue siendo el del runtime; new Date(…) y Date como tipo son la clase de estatic:date.
    if (this.usesDate() && !this.declares("Date")) this.inject("estatic:date", ["default"], ["Date"], "default");
    this.injectUsed("estatic:timers", ["clearTimeout", "clearInterval", "setImmediate", "clearImmediate", "queueMicrotask"]);
    this.injectUsed("estatic:async", ["AbortController", "AbortSignal"]);
    this.injectUsed("estatic:perf", ["performance"]);
    this.injectUsed("estatic:events", ["Event", "CustomEvent", "EventTarget"]);
    this.injectUsed("estatic:stream", ["ReadableStream", "WritableStream", "TransformStream"]);
    this.injectUsed(exceptions ? "node:url" : "estatic:url", ["URL", "URLSearchParams", "encodeURI", "decodeURI", "encodeURIComponent", "decodeURIComponent"]);
    this.injectUsed(exceptions ? facade + "encoding" : "estatic:encoding", ["TextEncoder", "TextDecoder", "atob", "btoa"]);
    if (exceptions) {
      this.injectUsed(facade + "fetch", ["fetch", "Headers", "Request", "Response", "Blob", "FormData"]);
      this.injectUsed(facade + "websocket", ["WebSocket"]);
      this.injectUsed(facade + "crypto", ["crypto"]);
    } else {
      this.injectUsed("estatic:fetch", ["Headers", "Request", "Response", "Blob", "FormData"]);
    }
    if (this.uses("structuredClone") && !this.declares("structuredClone")) this.inject(facade + "clone", ["structuredClone"], ["structuredClone"], "named");
    if (this.uses("Buffer") && !this.declares("Buffer")) this.inject("node:buffer", ["Buffer"], ["Buffer"], "named");
  }
  finish(): void {
    for (const module of ["env", "error", "events", "readline"]) {
      let names: string[] = []; let locals: string[] = [];
      for (const name of this.helpers) if (module == (["errno", "NodeError", "hasField"].includes(name) ? "error" : ["__identity", "EventEmitter"].includes(name) ? "events" : name == "__lines" ? "readline" : "env")) { names.push(name); locals.push("__node_" + name); }
      if (names.length > 0) this.inject(facade + (module == "readline" && this.readline == "readline/promises" ? "readline_promises" : module), names, locals, "named");
    }
  }
}
export function adaptNode(source: rc<CachedSource>, exceptions: boolean): void {
  if (!source.result.success || source.result.ast.root < 0) return;
  const adapter: NodeAdapter = new NodeAdapter(source); adapter.imports(); adapter.globals(exceptions); adapter.streams(); if (adapter.http) adapter.requestHeaders(); if (adapter.emitters.length > 0) adapter.events(); if (adapter.asserts.length > 0) adapter.assertions(); if (adapter.readline != "") adapter.lines(); adapter.processAccess(); if (exceptions) adapter.errors(); adapter.finish();
}
