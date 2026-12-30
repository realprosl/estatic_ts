import { catalogArg, catalogVariant, closestName, diagnosticAt, relatedArg, suggestionArg, SourceDiagnostic, quoteSource } from "../diag/index";
import { AttributeKind, EdgeRole, NodeKind, nodeKindName, AstNode, ParserToken } from "../parser/index";
import { nativeBuiltinNames, nativeBuiltinTypes } from "./builtins";
import { ModuleGraph } from "../modules/index";

export class BindingScope {
  parent: number; module: number; node: number; kind: string; symbols: number[];
  constructor(parent: number, module: number, node: number, kind: string) {
    this.parent = parent; this.module = module; this.node = node; this.kind = kind; this.symbols = [];
  }
}
export class BindingSymbol {
  name: string; kind: string; scope: number; module: number; node: number; declarations: number[];
  values: boolean; types: boolean; target: number; namespaceModule: number; typeOnly: boolean; invalid: boolean;
  constructor(name: string, kind: string, scope: number, module: number, node: number, values: boolean, types: boolean) {
    this.name = name; this.kind = kind; this.scope = scope; this.module = module; this.node = node;
    this.declarations = [node]; this.values = values; this.types = types; this.target = -1;
    this.namespaceModule = -1; this.typeOnly = false; this.invalid = false;
  }
}
export class BoundReference {
  module: number; node: number; scope: number; name: string; space: string; symbol: number; target: number; deferred: boolean;
  constructor(module: number, node: number, scope: number, name: string, space: string, symbol: number, target: number, deferred: boolean) {
    this.module = module; this.node = node; this.scope = scope; this.name = name; this.space = space;
    this.symbol = symbol; this.target = target; this.deferred = deferred;
  }
}
export class BoundExport {
  module: number; name: string; symbol: number; typeOnly: boolean; isExplicit: boolean;
  constructor(module: number, name: string, symbol: number, typeOnly: boolean, isExplicit: boolean) {
    this.module = module; this.name = name; this.symbol = symbol; this.typeOnly = typeOnly; this.isExplicit = isExplicit;
  }
}
export class BoundFile {
  scope: number; nodeScopes: number[]; declarations: number[]; parents: number[]; valueTargets: number[];
  constructor(scope: number, count: number) {
    this.scope = scope; this.nodeScopes = []; this.declarations = []; this.parents = []; this.valueTargets = [];
    for (let i: number = 0; i < count; i = i + 1) { this.nodeScopes.push(-1); this.declarations.push(-1); this.parents.push(-1); this.valueTargets.push(-1); }
  }
}
export class BindingResult {
  scopes: rc<BindingScope>[]; symbols: rc<BindingSymbol>[]; references: rc<BoundReference>[]; exports: BoundExport[];
  files: rc<BoundFile>[]; diagnostics: SourceDiagnostic[]; success: boolean;
  constructor() { this.scopes = []; this.symbols = []; this.references = []; this.exports = []; this.files = []; this.diagnostics = []; this.success = false; }
}
export function bindingChild(node: constRef<AstNode>, role: EdgeRole): number {
  for (const edge of node.edges) { if (edge.role == role) return edge.node; } return -1;
}
export function isBindingMember(kind: string): boolean {
  return kind == "ClassField" || kind == "ClassMethod" || kind == "InterfaceField" || kind == "InterfaceMethod" || kind == "EnumMember" || kind == "UnionVariantBinding";
}
export function callableBinding(kind: string): boolean {
  return kind == "FunctionDeclaration" || kind == "ArrowFunctionExpression" || kind == "ClassMethod" || kind == "InterfaceMethod";
}
export class ScopeWork {
  node: number; scope: number; reuse: boolean;
  constructor(node: number, scope: number, reuse: boolean) { this.node = node; this.scope = scope; this.reuse = reuse; }
}
export class Binder {
  // named: símbolos de un ámbito por nombre ("<ámbito>:<nombre>"), en orden de declaración.
  // files: módulo de cada ruta. exportNames: posición de cada export por nombre
  // ("<módulo>:<nombre>"); moduleEntries: las posiciones de los exports de cada módulo.
  graph: ModuleGraph; result: BindingResult; named: Map<string, number[]>; files: Map<string, number>; exportNames: Map<string, number>; moduleEntries: number[][];
  constructor(graph: ModuleGraph) {
    this.graph = graph; this.result = new BindingResult(); this.named = new Map<string, number[]>(); this.files = new Map<string, number>(); this.exportNames = new Map<string, number>(); this.moduleEntries = [];
    for (let m: number = 0; m < graph.modules.length; m = m + 1) { this.moduleEntries.push([]); if (!this.files.has(graph.modules[m].file)) this.files.set(graph.modules[m].file, m); }
  }
  report(module: number, node: number, message: string): void {
    const token: rc<ParserToken> = this.graph.modules[module].cached.result.ast.nodes[node].start;
    this.result.diagnostics.push(diagnosticAt("binder", message, this.graph.modules[module].file,this.graph.modules[module].cached.result.ast.nodes[node]));
  }
  scope(parent: number, module: number, node: number, kind: string): number {
    this.result.scopes.push(new BindingScope(parent, module, node, kind)); return this.result.scopes.length - 1;
  }
  declare(name: string, kind: string, scope: number, module: number, node: number, values: boolean, types: boolean): number {
    if (name == "") return -1;
    if ((kind == "FunctionDeclaration" || kind == "ClassMethod" || kind == "InterfaceMethod") && scope >= 0) {
      const known: Optional<number[]> = this.named.get(numberToString(scope) + ":" + name);
      if (known.isPresent()) for (const entry of known.value()) {
        if (this.result.symbols[entry].kind == kind) {
          this.result.symbols[entry].declarations.push(node); this.result.files[module].declarations[node] = entry; return entry;
        }
      }
    }
    const symbol: number = this.result.symbols.length;
    this.result.symbols.push(new BindingSymbol(name, kind, scope, module, node, values, types));
    if (scope >= 0) {
      this.result.scopes[scope].symbols.push(symbol);
      const key: string = numberToString(scope) + ":" + name; const known: Optional<number[]> = this.named.get(key);
      let list: number[] = known.isPresent() ? known.value() : []; list.push(symbol); this.named.set(key, list);
    }
    if (module >= 0 && node >= 0) this.result.files[module].declarations[node] = symbol;
    return symbol;
  }
  local(scope: number, name: string, space: string): number {
    // Mismo orden que en el ámbito; sin recorrer los demás nombres.
    const known: Optional<number[]> = this.named.get(numberToString(scope) + ":" + name);
    if (known.isPresent()) for (const symbol of known.value()) {
      const item: rc<BindingSymbol> = this.result.symbols[symbol];
      if ((space == "any" || (space == "value" && item.values) || (space == "type" && item.types) || (space == "query" && (item.values || item.namespaceModule >= 0 || (item.kind == "import" && this.result.symbols[this.origin(symbol)].values))))) return symbol;
    }
    return -1;
  }
  // "No existe 'x'" con sugerencia de typo aplicable o auto-import de estatic:*/proyecto.
  suggestStdlibImport(name: string): string {
    if (name == "readFile" || name == "writeFile" || name == "readDir" || name == "mkdir" || name == "exists" || name == "remove" || name == "stat") return "estatic:fs";
    if (name == "join" || name == "dirname" || name == "basename" || name == "extname" || name == "resolve" || name == "normalize") return "estatic:path";
    if (name == "nameof" || name == "typeName" || name == "funcInfo" || name == "paramNames" || name == "currentFunction" || name == "currentParams" || name == "callerName" || name == "callerLine" || name == "argText" || name == "fieldNames" || name == "fieldsOf" || name == "methodsOf" || name == "enumValues" || name == "hasField" || name == "isSameType" || name == "forEachField" || name == "staticAssert" || name == "compileError" || name == "compileWarning" || name == "embedText" || name == "embedBytes" || name == "buildEnv") return "estatic:meta";
    if (name == "describe" || name == "test" || name == "testAsync" || name == "expect" || name == "beforeEach" || name == "afterEach" || name == "assertEqual" || name == "assertThrows") return "estatic:test";
    if (name == "sha256" || name == "hmacSha256" || name == "randomBytes" || name == "randomUUID") return "estatic:crypto";
    if (name == "sleep" || name == "nowMs" || name == "monotonicMs") return "estatic:time";
    if (name == "fetch" || name == "serve") return "estatic:http";
    return "";
  }
  undeclared(module: number, node: number, scope: number, name: string): string {
    if (name == "super") return "E4506: 'super' solo se usa en los métodos y el constructor de una clase que extiende a otra";
    if (name == "any" || name == "unknown") return "E2001: No existe '" + name + "' en este ámbito\nayuda: compila con --" + name + ", o pon \"compiler\": { \"" + name + "\": true } en estatic.config.json" + catalogArg("nombre", name) + catalogVariant("dinamico");
    const file: string = this.graph.modules[module].file;
    const n: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[node];
    let visible: string[] = []; let current: number = scope;
    while (current >= 0) {
      for (const symbol of this.result.scopes[current].symbols) if (!isBindingMember(this.result.symbols[symbol].kind)) visible.push(this.result.symbols[symbol].name);
      current = this.result.scopes[current].parent;
    }
    const suggestion: string = closestName(name, visible);
    if (suggestion != "") {
      const fix: string = n.kind == NodeKind.IdentifierExpression
        ? suggestionArg(file, n.start.offset, n.end.endOffset, suggestion, "cambia '" + name + "' por '" + suggestion + "'", false)
        : "";
      return "E2001: No existe '" + name + "' en este ámbito\nayuda: ¿querías decir '" + suggestion + "'?" + catalogArg("nombre", name) + catalogArg("sugerencia", suggestion) + catalogVariant("sugerencia") + fix;
    }
    const stdlibMod: string = this.suggestStdlibImport(name);
    if (stdlibMod != "") {
      const impLine: string = "import { " + name + " } from \"" + stdlibMod + "\";\n";
      return "E2001: No existe '" + name + "' en este ámbito\nayuda: impórtalo desde '" + stdlibMod + "'" + catalogArg("nombre", name) + suggestionArg(file, 0, 0, impLine, "importa '" + name + "' desde '" + stdlibMod + "'");
    }
    return "E2001: No existe '" + name + "' en este ámbito\nayuda: declárala con 'let' o 'const', o impórtala de otro módulo" + catalogArg("nombre", name);
  }
  lookup(scope: number, name: string, space: string): number {
    let current: number = scope;
    while (current >= 0) {
      const found: number = this.local(current, name, space);
      if (found >= 0 && !isBindingMember(this.result.symbols[found].kind)) return found;
      if (name == "this" && this.result.scopes[current].kind == "function") return -1;
      current = this.result.scopes[current].parent;
    }
    return -1;
  }
  origin(symbol: number): number {
    let current: number = symbol;
    for (let i: number = 0; i < this.result.symbols.length && current >= 0; i = i + 1) {
      const next: number = this.result.symbols[current].target; if (next < 0) return current; current = next;
    }
    return -1;
  }
  collect(module: number): void {
    const arena: rc<AstNode>[] = this.graph.modules[module].cached.result.ast.nodes;
    const root: number = this.graph.modules[module].cached.result.ast.root;
    const moduleScope: number = this.result.files[module].scope;
    let stack: ScopeWork[] = [new ScopeWork(root, moduleScope, true)];
    while (stack.length > 0) {
      const work: ScopeWork = stack[stack.length - 1]; stack.pop();
      const node: rc<AstNode> = arena[work.node]; let scope: number = work.scope;
      let symbol: number = -1; const kind: string = nodeKindName(node.kind); const name: string = node.get(AttributeKind.Name);
      if (kind == "VariableDeclaration" || kind == "UsingDeclaration" || kind == "FunctionDeclaration") symbol = this.declare(name, kind, scope, module, work.node, true, false);
      else if (kind == "ClassDeclaration" || kind == "EnumDeclaration" || kind == "UnionDeclaration") symbol = this.declare(name, kind, scope, module, work.node, true, true);
      else if (kind == "InterfaceDeclaration" || kind == "TypeAliasDeclaration" || kind == "TypeParameter") symbol = this.declare(name, kind, scope, module, work.node, false, true);
      else if (kind == "Parameter" || kind == "ArrayBinding" || kind == "ObjectBinding") symbol = this.declare(name, kind, scope, module, work.node, true, false);
      else if (isBindingMember(kind)) symbol = this.declare(name, kind, scope, module, work.node, true, false);
      else if (kind == "Binding" && this.result.scopes[scope].kind == "UnionVariant") symbol = this.declare(name,"UnionVariantBinding",scope,module,work.node,true,false);
      else if (kind == "UnionVariant") {
        const outer: number = this.result.scopes[scope].parent;
        symbol = this.declare(name, kind, outer, module, work.node, true, false);
      } else if (kind == "ImportSpecifier") {
        const typeOnly: boolean = node.get(AttributeKind.TypeOnly) == "true";
        symbol = this.declare(node.get(AttributeKind.Local), "import", scope, module, work.node, !typeOnly, true);
        if (symbol >= 0) this.result.symbols[symbol].typeOnly = typeOnly;
      }
      if (kind == "Parameter" && node.get(AttributeKind.ParameterProperty) == "true") {
        const parent: number = this.result.scopes[scope].parent;
        if (parent >= 0) {
          this.declare(name, "ClassField", parent, module, work.node, true, false);
          this.result.files[module].declarations[work.node] = symbol;
        }
      }
      if (callableBinding(kind)) {
        scope = this.scope(scope, module, work.node, kind == "ArrowFunctionExpression" ? "arrow" : "function");
        if (kind == "ClassMethod" || kind == "InterfaceMethod") this.declare("this", "receiver", scope, module, -1, true, false);
      } else if (kind == "ClassDeclaration" || kind == "InterfaceDeclaration" || kind == "EnumDeclaration" || kind == "UnionDeclaration" || kind == "TypeAliasDeclaration") {
        scope = this.scope(scope, module, work.node, kind);
        if (kind == "ClassDeclaration") this.declare("this", "receiver", scope, module, -1, true, false);
      } else if (kind == "UnionVariant" || (kind == "BlockStatement" && !work.reuse) || kind == "ForStatement" || kind == "ForOfStatement" || kind == "ForInStatement" || kind == "SwitchStatement") scope = this.scope(scope, module, work.node, kind);
      this.result.files[module].nodeScopes[work.node] = scope;
      // Push in reverse to preserve source/edge order without recursive calls.
      for (let i: number = node.edges.length - 1; i >= 0; i = i - 1) {
        const child: number = node.edges[i].node;
        this.result.files[module].parents[child] = work.node;
        stack.push(new ScopeWork(child, scope, callableBinding(kind) && node.edges[i].role == EdgeRole.Body));
      }
    }
  }
  dependency(module: number, node: number): number {
    for (const request of this.graph.modules[module].requests) {
      if (request.node == node && this.files.has(request.dependency)) return this.files.get(request.dependency) ?? -1;
    }
    return -1;
  }
  exported(module: number, name: string): number {
    return this.exportNames.get(numberToString(module) + ":" + name) ?? -1;
  }
  // El nombre con que se importó una librería del runtime ("node:fs"): el usuario no ve su fichero.
  libraryName(module: number, dependency: number): string {
    const file: string = this.graph.modules[dependency].file; if (this.graph.library == "" || !file.startsWith(this.graph.library + "/")) return "";
    for (const request of this.graph.modules[module].requests) if (request.dependency == file) return "'" + request.specifier + "' ";
    return "";
  }
  target(module: number, dependency: number, node: number, name: string): number {
    const entry: number = this.exported(dependency, name);
    if (entry >= 0) return entry;
    const local: number = this.local(this.result.files[dependency].scope, name, "any");
    if (local >= 0) {
      const origin: rc<BindingSymbol> = this.result.symbols[local];
      let rel: string = "";
      if (origin.module >= 0 && origin.node >= 0) {
        const originNode: rc<AstNode> = this.graph.modules[origin.module].cached.result.ast.nodes[origin.node];
        rel = relatedArg(this.graph.modules[origin.module].file, originNode.start.offset, originNode.end.endOffset, "'" + name + "' se declara aquí sin 'export'");
      }
      this.report(module, node, "E2004: El símbolo '" + name + "' es privado\nayuda: añade 'export' a su declaración en el módulo origen" + rel);
    } else {
      const lib: string = this.libraryName(module, dependency);
      this.report(module, node, "E2005: El módulo " + lib + "no exporta '" + name + "'" + catalogArg("modulo", lib) + catalogArg("nombre", name));
    }
    return -1;
  }
  sameBinding(left: number, right: number): boolean {
    const a: number = this.origin(left); const b: number = this.origin(right);
    if (a == b) return true;
    return a >= 0 && b >= 0 && this.result.symbols[a].namespaceModule >= 0 && this.result.symbols[a].namespaceModule == this.result.symbols[b].namespaceModule;
  }
  publish(module: number, name: string, symbol: number, typeOnly: boolean, isExplicit: boolean, node: number): void {
    const old: number = this.exported(module, name);
    if (old < 0) {
      this.exportNames.set(numberToString(module) + ":" + name, this.result.exports.length); this.moduleEntries[module].push(this.result.exports.length);
      this.result.exports.push(new BoundExport(module, name, symbol, typeOnly, isExplicit)); return;
    }
    if (!isExplicit && this.result.exports[old].isExplicit) return;
    if (isExplicit || !this.sameBinding(this.result.exports[old].symbol, symbol) || this.result.exports[old].typeOnly != typeOnly)
      this.report(module, node, isExplicit ? "E2003: Export duplicado '" + name + "'" : "E2003: Reexport ambiguo '" + name + "'");
  }
  // Un símbolo por export del prelude, como un import implícito; una
  // declaración local o un import explícito lo tapan (lookup no cambia).
  fillPrelude(prelude: number): void {
    let names: string[] = [];
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) {
      if (!this.graph.prelude.includes(this.graph.modules[m].file)) continue;
      for (const exported of this.result.exports) {
        if (exported.module != m || exported.name == "default") continue;
        const root: number = this.graph.modules[m].cached.result.ast.root;
        if (names.includes(exported.name)) { this.report(m, root, "Dos módulos del prelude exportan '" + exported.name + "'"); continue; }
        if (this.local(0, exported.name, "any") >= 0) { this.report(m, root, "El prelude no puede redefinir el builtin '" + exported.name + "'"); continue; }
        names.push(exported.name); const origin: number = this.origin(exported.symbol);
        const sid: number = this.declare(exported.name, "import", prelude, m, -1, !exported.typeOnly && this.result.symbols[origin].values, this.result.symbols[origin].types);
        this.result.symbols[sid].target = exported.symbol; this.result.symbols[sid].typeOnly = exported.typeOnly;
      }
    }
  }
  imports(module: number): void {
    const arena: rc<AstNode>[] = this.graph.modules[module].cached.result.ast.nodes;
    // #415: const m = await import("./x") dentro de una función: el módulo es el de su carga oculta.
    for (let at: number = 0; at < arena.length; at = at + 1) if (arena[at].kind == NodeKind.ImportDeclaration && arena[at].get(AttributeKind.Form) == "dynamic") {
      let dependency: number = -1;
      for (const request of this.graph.modules[module].requests) if (arena[request.node].get(AttributeKind.Form) == "dynamicLoad" && arena[request.node].get(AttributeKind.Source) == arena[at].get(AttributeKind.Source)) dependency = this.dependency(module, request.node);
      for (const edge of arena[at].edges) if (edge.role == EdgeRole.Specifiers && dependency >= 0) { const sid: number = this.result.files[module].declarations[edge.node]; if (sid >= 0) this.result.symbols[sid].namespaceModule = dependency; }
    }
    for (const request of this.graph.modules[module].requests) {
      const node: rc<AstNode> = arena[request.node]; if (node.kind != NodeKind.ImportDeclaration) continue;
      const dependency: number = this.dependency(module, request.node); if (dependency < 0) continue;
      for (const edge of node.edges) {
        if (edge.role != EdgeRole.Specifiers) continue;
        const specifier: rc<AstNode> = arena[edge.node]; const sid: number = this.result.files[module].declarations[edge.node];
        if (sid < 0) continue;
        if (specifier.get(AttributeKind.Form) == "namespace") { this.result.symbols[sid].namespaceModule = dependency; continue; }
        const entry: number = this.target(module, dependency, edge.node, specifier.get(AttributeKind.Imported));
        if (entry < 0) { this.result.symbols[sid].invalid = true; continue; }
        const exported: BoundExport = this.result.exports[entry]; const origin: number = this.origin(exported.symbol);
        this.result.symbols[sid].target = exported.symbol;
        this.result.symbols[sid].typeOnly = this.result.symbols[sid].typeOnly || exported.typeOnly;
        this.result.symbols[sid].values = !this.result.symbols[sid].typeOnly && this.result.symbols[origin].values;
        this.result.symbols[sid].types = this.result.symbols[origin].types;
      }
    }
  }
  directExports(module: number): void {
    const arena: rc<AstNode>[] = this.graph.modules[module].cached.result.ast.nodes;
    const root: number = this.graph.modules[module].cached.result.ast.root;
    for (const edge of arena[root].edges) {
      const node: rc<AstNode> = arena[edge.node]; const sid: number = this.result.files[module].declarations[edge.node];
      if (node.kind == NodeKind.ExportDefaultDeclaration) {
        const declaration: number = bindingChild(node, EdgeRole.Declaration); let target: number = this.result.files[module].declarations[declaration];
        if (target < 0) {
          const kind: string = nodeKindName(arena[declaration].kind);
          target = this.declare("default", kind, -1, module, declaration, true, kind == "ClassDeclaration");
        }
        this.publish(module, "default", target, false, true, edge.node);
      } else if (node.get(AttributeKind.Exported) == "true" && sid >= 0) {
        const old: number = this.exported(module, node.get(AttributeKind.Name));
        if (old < 0 || node.kind != NodeKind.FunctionDeclaration || this.result.exports[old].symbol != sid) this.publish(module, node.get(AttributeKind.Name), sid, false, true, edge.node);
      } else if (node.get(AttributeKind.Exported) == "true" && node.get(AttributeKind.Pattern) != "") {
        for (const item of node.edges) {
          if (item.role == EdgeRole.ArrayBindings || item.role == EdgeRole.ObjectBindings) {
            const target: number = this.result.files[module].declarations[item.node];
            if (target >= 0) this.publish(module, arena[item.node].get(AttributeKind.Name), target, false, true, item.node);
          }
        }
      }
    }
  }
  moduleExports(module: number): void {
    const arena: rc<AstNode>[] = this.graph.modules[module].cached.result.ast.nodes;
    const root: number = this.graph.modules[module].cached.result.ast.root;
    for (const edge of arena[root].edges) {
      const node: rc<AstNode> = arena[edge.node];
      if (node.kind == NodeKind.ExportNamedDeclaration) {
        const dependency: number = this.dependency(module, edge.node);
        for (const item of node.edges) {
          if (item.role != EdgeRole.Specifiers) continue;
          const specifier: rc<AstNode> = arena[item.node]; const name: string = specifier.get(AttributeKind.Name); let symbol: number = -1;
          let typeOnly: boolean = node.get(AttributeKind.TypeOnly) == "true" || specifier.get(AttributeKind.TypeOnly) == "true";
          if (dependency >= 0) {
            const entry: number = this.target(module, dependency, item.node, name);
            if (entry >= 0) { symbol = this.result.exports[entry].symbol; typeOnly = typeOnly || this.result.exports[entry].typeOnly; }
          } else {
            symbol = this.local(this.result.files[module].scope, name, "any");
            if (symbol < 0) this.report(module, item.node, "No existe el nombre exportado '" + name + "'");
            else typeOnly = typeOnly || this.result.symbols[symbol].typeOnly;
          }
          if (symbol >= 0) this.publish(module, specifier.get(AttributeKind.Alias) == "" ? name : specifier.get(AttributeKind.Alias), symbol, typeOnly, true, item.node);
        }
      } else if (node.kind == NodeKind.ExportAllDeclaration && node.get(AttributeKind.Namespace) != "") {
        const dependency: number = this.dependency(module, edge.node); if (dependency < 0) continue;
        const symbol: number = this.declare(node.get(AttributeKind.Namespace), "namespace", -1, module, edge.node, true, true);
        this.result.symbols[symbol].namespaceModule = dependency;
        this.publish(module, node.get(AttributeKind.Namespace), symbol, node.get(AttributeKind.TypeOnly) == "true", true, edge.node);
      }
    }
    for (const request of this.graph.modules[module].requests) {
      const node: rc<AstNode> = arena[request.node]; if (node.kind != NodeKind.ExportAllDeclaration || node.get(AttributeKind.Namespace) != "") continue;
      const dependency: number = this.dependency(module, request.node); if (dependency < 0) continue;
      // Copia: publish añade a esta misma lista si un módulo se reexporta a sí mismo.
      const entries: number[] = this.moduleEntries[dependency];
      for (const at of entries) {
        const entry: BoundExport = this.result.exports[at];
        if (entry.name != "default") this.publish(module, entry.name, entry.symbol, entry.typeOnly || node.get(AttributeKind.TypeOnly) == "true", false, request.node);
      }
    }
  }
  duplicates(): void {
    for (let scopeId: number = 0; scopeId < this.result.scopes.length; scopeId = scopeId + 1) {
      const scope: rc<BindingScope> = this.result.scopes[scopeId];
      for (let i: number = 0; i < scope.symbols.length; i = i + 1) {
        const current: rc<BindingSymbol> = this.result.symbols[scope.symbols[i]]; if ((current.module) < 0) continue;
        const known: Optional<number[]> = this.named.get(numberToString(scopeId) + ":" + current.name);
        if (known.isPresent()) for (const other of known.value()) {
          if (other == scope.symbols[i]) break;
          const old: rc<BindingSymbol> = this.result.symbols[other];
          if (((old.values && current.values) || (old.types && current.types))) {
            let rel: string = "";
            if (old.module >= 0 && old.node >= 0) {
              const firstNode: rc<AstNode> = this.graph.modules[old.module].cached.result.ast.nodes[old.node];
              rel = relatedArg(this.graph.modules[old.module].file, firstNode.start.offset, firstNode.end.endOffset, "'" + current.name + "' ya se declaró aquí");
            }
            this.report(current.module, current.node, "E2003: Declaración duplicada '" + current.name + "'" + catalogArg("nombre", current.name) + rel);
            break;
          }
        }
        if (current.kind == "FunctionDeclaration" && current.declarations.length > 1) {
          let visibility: string = ""; let first: boolean = true;
          for (const declaration of current.declarations) {
            const node: rc<AstNode> = this.graph.modules[current.module].cached.result.ast.nodes[declaration];
            const parent: number = this.result.files[current.module].parents[declaration];
            let exported: string = node.get(AttributeKind.Exported);
            if (parent >= 0 && this.graph.modules[current.module].cached.result.ast.nodes[parent].kind == NodeKind.ExportDefaultDeclaration) exported = "true";
            if (!first && visibility != exported) this.report(current.module, declaration, "E2003: Las sobrecargas requieren la misma visibilidad");
            first = false; visibility = exported;
          }
        }
      }
    }
  }
  reference(module: number, node: number, name: string, space: string): number {
    let scope: number = this.result.files[module].nodeScopes[node];
    const definition: string = this.graph.modules[module].cached.result.ast.nodes[node].get(AttributeKind.GeneratedDefinition);
    if (definition != "" && this.files.has(definition)) scope = this.result.files[this.files.get(definition) ?? 0].scope;
    let sid: number = this.lookup(scope, name, space);
    // Con --ref-objects, `this` como tipo es la clase: add(n: number): this.
    if (name == "this" && space == "type" && this.graph.modules[module].refObjects) { let at: number = scope; while (at >= 0 && this.result.scopes[at].kind != "ClassDeclaration") at = this.result.scopes[at].parent; if (at >= 0) sid = this.result.files[module].declarations[this.result.scopes[at].node]; }
    if (sid < 0) {
      const other: number = this.lookup(scope, name, "any");
      this.report(module, node, other >= 0 ? "E2002: El nombre '" + name + "' no está disponible como " + space + catalogArg("nombre", name) + catalogArg("espacio", space) : this.undeclared(module, node, scope, name));
    }
    const target: number = this.origin(sid);
    this.result.references.push(new BoundReference(module, node, scope, name, space, sid, target, false)); return sid;
  }
  namespaceMember(module: number, node: number, receiver: number, member: string, space: string): number {
    const origin: number = this.origin(receiver); if (origin < 0) return -1;
    const dependency: number = this.result.symbols[origin].namespaceModule;
    if (dependency < 0) return -1;
    const entry: number = this.target(module, dependency, node, member); let symbol: number = -1;
    if (entry >= 0) {
      symbol = this.result.exports[entry].symbol; const target: number = this.origin(symbol);
      if ((space == "value" && (this.result.exports[entry].typeOnly || !this.result.symbols[target].values)) || (space == "type" && !this.result.symbols[target].types)) this.report(module, node, "E2004: El miembro '" + member + "' no está disponible como " + space + catalogArg("nombre", member) + catalogArg("espacio", space));
    }
    const scope: number = this.result.files[module].nodeScopes[node]; const referenceOrigin: number = this.origin(symbol);
    this.result.references.push(new BoundReference(module, node, scope, member, space, symbol, referenceOrigin, false)); return symbol;
  }
  typeReferences(module: number, node: number, text: string, firstValue: boolean): void {
    let at: number = 0; let previous: string = ""; let first: boolean = true;
    while (at < text.length) {
      // Un literal de tipo (`$lit:<tipo>=<valor>`) no es un nombre: su valor
      // ya esta codificado en el texto y no se resuelve en el scope. Se salta
      // entero para que el valor no se interprete como un identificador.
      if (text.slice(at, at + 5) == "$lit:") {
        at = at + 5;
        while (at < text.length && text.charAt(at) != "|") {
          if (text.charAt(at) == "\\") at = at + 1;
          at = at + 1;
        }
        continue;
      }
      const c: string = text.charAt(at); const code: number = text.charCodeAt(at);
      if (c == "\"" || c == "'") {
        const quote: string = c; at = at + 1;
        while (at < text.length && text.charAt(at) != quote) { if (text.charAt(at) == "\\") at = at + 1; at = at + 1; }
        at = at + 1; continue;
      }
      if (code >= 128 || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || c == "_" || c == "$") {
        const start: number = at; at = at + 1;
        while (at < text.length) {
          const b: number = text.charCodeAt(at); const character: string = text.charAt(at);
          if (!(b >= 128 || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || character == "_" || character == "$" || (c == "$" && character == "#"))) break;
          at = at + 1;
        }
        const firstName: boolean = first;
        let name: string = text.slice(start, at); let space: string = firstValue && first ? "value" : "type"; first = false;
        if (name.startsWith("$typeof$")) { name = name.slice(8, name.length); space = "query"; }
        // Campo de un tipo derivado ($fieldof$campo$X): se enlaza X.
        if (name.startsWith("$fieldof$") || name.startsWith("$fieldreq$")) { const tail: string = name.slice(name.startsWith("$fieldof$") ? 9 : 10, name.length); name = tail.slice(tail.indexOf("$", 0) + 1, tail.length); }
        // Miembro heredado de otra interfaz ($paramof$n$método$X, $returnof$método$X): se enlaza X.
        if (name.startsWith("$paramof$") || name.startsWith("$returnof$")) { let tail: string = name.slice(name.startsWith("$paramof$") ? 9 : 10, name.length); if (name.startsWith("$paramof$")) tail = tail.slice(tail.indexOf("$", 0) + 1, tail.length); name = tail.slice(tail.indexOf("$", 0) + 1, tail.length); }
        // #223: el tipo del valor de un campo de literal se resuelve en el checker.
        if (name.startsWith("$valueof$")) { previous = ""; continue; }
        // #227/#228: tipos condicionales, infer y never se resuelven en el checker.
        if (name == "$cond" || name == "$dcond" || name.startsWith("$infer$") || name == "never" || name == "$mapped" || name == "$key$" || name == "$tpl" || name == "$dict" || name == "$pred" || name == "$assert" || name.startsWith("$param$")) { previous = ""; continue; }
        if (previous == "[" && start >= 2) {
          const before: string = text.charAt(start - 2);
          // T[N] con N una constante es un array fijo; T[number], T[K] con K un tipo y
          // T[keyof U] son accesos por índice (#225) y se enlazan como tipos.
          if (before != "" && before != "(" && before != "," && before != "[" && before != " " && name != "number" && name != "string" && name != "keyof" && this.lookup(this.result.files[module].nodeScopes[node], name, "value") >= 0) space = "value";
        }
        if (name == "readonly" || name == "keyof") { previous = ""; continue; }
        // --any y --unknown: los resuelve el checker.
        if (space == "type" && ((name == "any" && this.graph.modules[module].anyValues) || (name == "unknown" && this.graph.modules[module].unknownValues) || (name == "object" && (this.graph.modules[module].anyValues || this.graph.modules[module].unknownValues))) && this.lookup(this.result.files[module].nodeScopes[node], name, "type") < 0) { previous = ""; continue; }
        // `new Error(…)` construye el BaseError del prelude (Error es una interfaz).
        if (name == "Error" && space == "value" && firstName && this.lookup(this.result.files[module].nodeScopes[node], "Error", "value") < 0 && this.lookup(this.result.files[module].nodeScopes[node], "BaseError", "value") >= 0) name = "BaseError";
        // T | undefined (o null) se resuelve en el checker como Optional<T>.
        if ((name == "undefined" || name == "null") && space == "type") { previous = ""; continue; }
        let receiver: number = this.reference(module, node, name, space);
        while (text.charAt(at) == ".") {
          at = at + 1; const begin: number = at;
          while (at < text.length) {
            const b: number = text.charCodeAt(at);
            if (!(b >= 128 || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || (b >= 48 && b <= 57) || text.charAt(at) == "_" || text.charAt(at) == "$")) break;
            at = at + 1;
          }
          const member: string = text.slice(begin, at); const origin: number = this.origin(receiver);
          if (origin >= 0 && this.result.symbols[origin].namespaceModule >= 0) receiver = this.namespaceMember(module, node, receiver, member, space);
          else { this.result.references.push(new BoundReference(module, node, this.result.files[module].nodeScopes[node], member, space, -1, -1, true)); receiver = -1; }
        }
        if (firstValue && firstName) this.namespaceValue(module, node, receiver);
        previous = "";
      } else { if (c != " ") previous = c; at = at + 1; }
    }
  }
  namespaceValue(module: number, node: number, receiver: number): void {
    const origin: number = this.origin(receiver);
    if (origin < 0 || (this.result.symbols[origin].namespaceModule) < 0) return;
    const parent: number = this.result.files[module].parents[node];
    if (parent >= 0) {
      const owner: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[parent];
      if ((owner.kind == NodeKind.MemberExpression || owner.kind == NodeKind.MemberCallExpression) && bindingChild(owner, EdgeRole.Object) == node) return;
    }
    this.report(module, node, "E2006: Un namespace requiere un miembro estático; no es un valor runtime");
  }
  uses(module: number): void {
    const arena: rc<AstNode>[] = this.graph.modules[module].cached.result.ast.nodes;
    // Arena allocation order is not evaluation order. Child references are
    // resolved through their node IDs; only reachable nodes receive scopes.
    for (let id: number = 0; id < arena.length; id = id + 1) {
      const scope: number = this.result.files[module].nodeScopes[id]; if (scope < 0) continue;
      const node: rc<AstNode> = arena[id];
      if (node.kind == NodeKind.IdentifierExpression || node.kind == NodeKind.GenericIdentifierExpression) {
        const parent: number = this.result.files[module].parents[id]; let typeOperand: boolean = false;
        if (parent >= 0) { const expression: rc<AstNode> = arena[parent]; typeOperand = expression.kind == NodeKind.BinaryExpression && expression.get(AttributeKind.Operator) == "instanceof" && bindingChild(expression,EdgeRole.Right) == id; }
        if (typeOperand) this.typeReferences(module,id,node.get(AttributeKind.Name),false);
        else { const symbol: number = this.reference(module, id, node.get(AttributeKind.Name), "value"); this.namespaceValue(module, id, symbol); }
      } else if (node.kind == NodeKind.CallExpression && node.get(AttributeKind.Callee) != "") {
        const symbol: number = this.reference(module, id, node.get(AttributeKind.Callee), "value"); this.namespaceValue(module, id, symbol);
      }
      else if (node.kind == NodeKind.NewExpression) this.typeReferences(module, id, node.get(AttributeKind.ClassName), true);
      for (const attribute of node.attributes) {
        if (attribute.name == AttributeKind.DeclaredType || attribute.name == AttributeKind.Type || attribute.name == AttributeKind.ReturnType || attribute.name == AttributeKind.Constraint || attribute.name == AttributeKind.TargetType || attribute.name == AttributeKind.TypeArgument || attribute.name == AttributeKind.Payload || attribute.name == AttributeKind.Extends || attribute.name == AttributeKind.Implements || (node.kind == NodeKind.TypeParameter && attribute.name == AttributeKind.Default)) this.typeReferences(module, id, attribute.value, false);
      }
    }
    // Resolve static namespace chains after lexical names, in dependency order
    // of expression nodes (parser allocates member parents after their object).
    // receivers[n]: símbolo de la última referencia de valor resuelta al nodo n
    // de este módulo. Se mantiene al día con las referencias que se añaden en el
    // bucle (cadenas a.b.c), en lugar de recorrer todas las del proyecto por cada
    // acceso a miembro, que era cuadrático.
    let receivers: number[] = []; for (let n: number = 0; n < arena.length; n = n + 1) receivers.push(-1);
    let seen: number = 0;
    for (let id: number = 0; id < arena.length; id = id + 1) {
      const node: rc<AstNode> = arena[id]; const scope: number = this.result.files[module].nodeScopes[id];
      if (scope < 0 || (node.kind != NodeKind.MemberExpression && node.kind != NodeKind.MemberCallExpression)) continue;
      for (; seen < this.result.references.length; seen = seen + 1) { const reference: rc<BoundReference> = this.result.references[seen]; if (reference.module == module && reference.space == "value" && !reference.deferred && reference.node >= 0 && reference.node < receivers.length) receivers[reference.node] = reference.symbol; }
      const object: number = bindingChild(node, EdgeRole.Object); const receiver: number = object >= 0 && object < receivers.length ? receivers[object] : -1;
      const origin: number = this.origin(receiver);
      const member: string = node.kind == NodeKind.MemberExpression ? node.get(AttributeKind.Member) : node.get(AttributeKind.Method);
      if (origin >= 0 && this.result.symbols[origin].namespaceModule >= 0) {
        if (node.get(AttributeKind.Optional) == "true") this.report(module, id, "E2006: Un namespace no admite acceso opcional");
        const symbol: number = this.namespaceMember(module, id, receiver, member, "value"); this.namespaceValue(module, id, symbol);
      }
      else this.result.references.push(new BoundReference(module, id, scope, member, "member", -1, -1, true));
    }
  }
  bind(): BindingResult {
    this.result = new BindingResult(); this.named = new Map<string, number[]>();
    for (const diagnostic of this.graph.diagnostics) this.result.diagnostics.push(diagnostic);
    if (!this.graph.success) return this.result;
    this.scope(-1, -1, -1, "builtins");
    for (const name of bindingBuiltinValues()) this.declare(name, "builtin", 0, -1, -1, true, false);
    for (const name of bindingBuiltinTypes()) this.declare(name, "builtin-type", 0, -1, -1, false, true);
    // Prelude (#165): ámbito entre los builtins y los módulos del programa. Los
    // módulos del prelude cuelgan de los builtins (entre ellos, import a mano).
    const prelude: number = this.scope(0, -1, -1, "prelude");
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) {
      const scope: number = this.scope(this.graph.prelude.includes(this.graph.modules[m].file) ? 0 : prelude, m, this.graph.modules[m].cached.result.ast.root, "module");
      this.result.files.push(new BoundFile(scope, this.graph.modules[m].cached.result.ast.nodes.length));
      this.collect(m);
    }
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) this.directExports(m);
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) { this.imports(m); this.moduleExports(m); }
    this.fillPrelude(prelude);
    this.duplicates();
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) this.uses(m);
    for (const ref of this.result.references) if (ref.space == "value" && !ref.deferred && this.result.files[ref.module].valueTargets[ref.node] < 0) this.result.files[ref.module].valueTargets[ref.node] = ref.target;
    this.result.success = this.result.diagnostics.length == 0; return this.result;
  }
}
export function bindProject(graph: ModuleGraph): BindingResult {
  let binder: Binder = new Binder(graph); return binder.bind();
}

export function bindingBuiltinValues(): string[] { let names: string[] = ["i8","u8","i16","u16","i32","u32","i64","u64","f32","f64","optionalIsPresent","optionalValueOr","optionalOrElse","resultOk","resultErr","resultIsOk","resultValueOr","Date","JSON","Symbol","BigInt","Number","Boolean","null","WeakRef","WeakMap","WeakSet","ArrayBuffer","DataView","Int8Array","Uint8Array","Int16Array","Uint16Array","Int32Array","Uint32Array","Float32Array","Float64Array","Map","Math","Optional","Promise","Result","Server","Set","String","Array","Object","__noExtend","__noThrow","all","cancel","cancelTimer","cancellationToken","compilerRoot","comptime","console","constRef","createCancellation","err","isCancelled","match","move","numberToString","ok","optionalNone","optionalSome","otherwise","print","printError","promiseAll","promiseRace","race","ref","resolveImportPath","resolveProjectPath","setInterval","setTimeout","sleep","spawn","stopLoop","undefined","when","whenType","write","writeError"]; for (const name of nativeBuiltinNames()) if (!names.includes(name)) names.push(name); return names; }

export function bindingBuiltinTypes(): string[] { let names: string[] = ["Array", "ArrayLike", "Awaited", "ArrayBuffer", "DataView", "Int8Array", "Uint8Array", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array",  "CancellationSource", "Capitalize", "CancellationToken", "Console", "Exclude", "Extract", "HttpClientResponse", "JsonValue", "Map", "MatchCase", "MatchCaseResult", "MatchDefaultCase", "MatchResult", "MatchTypeCase", "Lowercase", "MatchValueCase", "NonNullable", "NonThrowable", "Optional", "Parameters", "Phantom", "Promise", "Request", "ReturnType", "Generator", "Iterable", "IterableIterator", "Iterator", "AsyncGenerator", "AsyncIterable", "AsyncIterableIterator", "AsyncIterator", "IteratorResult", "Uncapitalize", "Uppercase", "Response", "Result", "Sealed", "Server", "Set", "StringInstance", "TcpConnection", "TcpListener", "Timer", "TlsConnection", "TlsContext", "boolean", "constPtr", "constRef", "constRc", "rc", "weak", "WeakRef", "WeakMap", "WeakSet", "f32", "f64", "i16", "i32", "i64", "i8", "number", "ptr", "readonly", "ref", "string", "symbol", "bigint", "u16", "u32", "u64", "u8", "void"]; for (const name of nativeBuiltinTypes()) if (!names.includes(name)) names.push(name); return names; }
