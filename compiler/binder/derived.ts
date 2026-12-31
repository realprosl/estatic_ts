// Tipos derivados (Partial, Required, Readonly, Pick, Omit) y resto de objeto ({ a, ...resto }).
// El parser deja una interfaz sintética sin campos con Underlying = "Tipo#X#claves";
// antes de enlazar se le copian los campos de X (local o importado). El tipo de cada
// campo es una consulta ($fieldof$campo$X) que resuelve el checker en ese módulo,
// así sirve también con imports y genéricos (Box<number>).
import { diagnosticAt } from "../diag/index";
import { AttributeKind, EdgeRole, NodeKind, AstNode, AstAttribute, AstEdge, ParserToken, isCallableNodeKind } from "../parser/index";
import { ModuleGraph, claimGraph, ownModule, ownNode } from "../modules/index";

export class DerivedExpander {
  graph: ModuleGraph; visited: Set<string>; active: Set<string>; searching: Set<number>; constructorNode: number; foundModule: number; foundNode: number;
  constructor(graph: ModuleGraph) { this.graph = graph; claimGraph(this.graph); this.visited = new Set<string>(); this.active = new Set<string>(); this.searching = new Set<number>(); this.constructorNode = -1; this.foundModule = -1; this.foundNode = -1; }
  report(module: number, node: number, message: string): void {
    this.graph.diagnostics.push(diagnosticAt("binder", message, this.graph.modules[module].file, this.graph.modules[module].cached.result.ast.nodes[node]));
  }
  // Declaración de nivel superior con ese nombre (en foundModule/foundNode).
  find(module: number, name: string, depth: number = 0): boolean {
    if (depth > 64) return false;
    const findKey: string = "find:" + numberToString(module) + ":" + name;
    if (this.active.has(findKey)) return false;
    this.active.add(findKey);
    const root: number = this.graph.modules[module].cached.result.ast.root;
    for (const edge of this.graph.modules[module].cached.result.ast.nodes[root].edges) {
      const node: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[edge.node];
      if ((node.kind == NodeKind.InterfaceDeclaration || node.kind == NodeKind.ClassDeclaration || node.kind == NodeKind.EnumDeclaration || node.kind == NodeKind.TypeAliasDeclaration) && node.get(AttributeKind.Name) == name) { this.foundModule = module; this.foundNode = edge.node; this.active.delete(findKey); return true; }
      // export default class X.
      if (node.kind == NodeKind.ExportDefaultDeclaration) for (const inner of node.edges) if (inner.role == EdgeRole.Declaration && this.nodeAt(module, inner.node).kind == NodeKind.ClassDeclaration && (name == "default" || this.nodeAt(module, inner.node).get(AttributeKind.Name) == name)) { this.foundModule = module; this.foundNode = inner.node; this.active.delete(findKey); return true; }
    }
    for (const request of this.graph.modules[module].requests) {
      const node: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[request.node]; if (node.kind != NodeKind.ImportDeclaration) continue;
      for (const edge of node.edges) if (edge.role == EdgeRole.Specifiers) {
        const specifier: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[edge.node];
        if (specifier.get(AttributeKind.Local) != name || specifier.get(AttributeKind.Form) == "namespace") continue;
        for (let at: number = 0; at < this.graph.modules.length; at = at + 1) if (this.graph.modules[at].file == request.dependency) { const hit: boolean = this.find(at, specifier.get(AttributeKind.Imported), depth + 1); this.active.delete(findKey); return hit; }
      }
    }
    // export { X } from "./otro" y export * from "./otro".
    for (const request of this.graph.modules[module].requests) {
      const node: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[request.node]; let wanted: string = "";
      if (node.kind == NodeKind.ExportAllDeclaration && node.get(AttributeKind.Namespace) == "") wanted = name;
      if (node.kind == NodeKind.ExportNamedDeclaration) for (const edge of node.edges) if (edge.role == EdgeRole.Specifiers) {
        const specifier: rc<AstNode> = this.graph.modules[module].cached.result.ast.nodes[edge.node]; const shown: string = specifier.get(AttributeKind.Alias) == "" ? specifier.get(AttributeKind.Name) : specifier.get(AttributeKind.Alias); if (shown == name) wanted = specifier.get(AttributeKind.Name);
      }
      if (wanted != "" && !this.searching.has(module)) {
        for (let at: number = 0; at < this.graph.modules.length; at = at + 1) if (this.graph.modules[at].file == request.dependency) { this.searching.add(module); const found: boolean = this.find(at, wanted, depth + 1); this.searching.delete(module); if (found) { this.active.delete(findKey); return true; } }
      }
    }
    this.active.delete(findKey);
    return false;
  }
  // Como find, y además los nombres del preludio (Error, ErrorOptions…), que no se importan.
  findGlobal(module: number, name: string): boolean {
    if (this.find(module, name)) return true;
    for (let at: number = 0; at < this.graph.modules.length; at = at + 1) if (this.graph.prelude.includes(this.graph.modules[at].file) && this.find(at, name)) return true;
    return false;
  }
  // La declaración con campos de un tipo, siguiendo alias (en foundModule/foundNode).
  shape(module: number, text: string, depth: number = 0): boolean {
    if (depth > 64) return false;
    let name: string = text; const open: number = name.indexOf("<", 0); if (open > 0) name = name.slice(0, open);
    const shapeKey: string = "shape:" + numberToString(module) + ":" + name;
    if (this.active.has(shapeKey)) return false;
    this.active.add(shapeKey);
    if (!this.findGlobal(module, name)) { this.active.delete(shapeKey); return false; }
    const where: number = this.foundModule; const at: number = this.foundNode; const node: rc<AstNode> = this.graph.modules[where].cached.result.ast.nodes[at];
    if (node.kind == NodeKind.EnumDeclaration) { this.active.delete(shapeKey); return false; }
    if (node.kind == NodeKind.TypeAliasDeclaration) { const res: boolean = this.shape(where, node.get(AttributeKind.Type), depth + 1); this.active.delete(shapeKey); return res; }
    if (node.get(AttributeKind.Underlying) != "") this.expand(where, at);
    this.inherit(where, at); this.foundModule = where; this.foundNode = at; this.active.delete(shapeKey); return true;
  }
  expand(module: number, id: number): void {
    const key: string = numberToString(module) + ":" + numberToString(id);
    if (this.visited.has(key)) return; this.visited.add(key);
    for (const edge of this.graph.modules[module].cached.result.ast.nodes[id].edges) if (edge.role == EdgeRole.Fields) return;
    const parts: string[] = this.graph.modules[module].cached.result.ast.nodes[id].get(AttributeKind.Underlying).split("#");
    if (parts.length < 3) return;
    const kind: string = parts[0]; const source: string = parts[1]; let keys: string[] = []; if (parts[2] != "") keys = parts[2].split(",");
    if (kind == "Mapped") { this.mapped(module, id, source); return; }
    if (kind == "Record") {
      for (const name of keys) {
        let item: rc<AstNode> = new AstNode(NodeKind.InterfaceField, this.graph.modules[module].cached.result.ast.nodes[id].start, this.graph.modules[module].cached.result.ast.nodes[id].end);
        item.attributes.push(new AstAttribute(AttributeKind.Name, name)); item.attributes.push(new AstAttribute(AttributeKind.Type, source)); item.attributes.push(new AstAttribute(AttributeKind.Optional, "false"));
        ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(item);
        ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges.push(new AstEdge(EdgeRole.Fields, this.graph.modules[module].cached.result.ast.nodes.length - 1));
      }
      return;
    }
    // const { a, ...resto } = x con x dinámico: el resto también lo es.
    if (kind == "Omit" && this.graph.modules[module].anyValues && (source == "any" || source.startsWith("$dict<"))) { ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].kind = NodeKind.TypeAliasDeclaration; this.graph.modules[module].cached.result.ast.nodes[id].attributes.push(new AstAttribute(AttributeKind.Type, source)); return; }
    if (!this.shape(module, source)) { this.report(module, id, kind + "<" + source + ">: '" + source + "' tiene que ser una interfaz, una clase o un tipo objeto con nombre"); return; }
    const where: number = this.foundModule; const at: number = this.foundNode; let names: string[] = [];
    for (const edge of this.graph.modules[where].cached.result.ast.nodes[at].edges) if (edge.role == EdgeRole.Fields) {
      const field: rc<AstNode> = this.graph.modules[where].cached.result.ast.nodes[edge.node]; if (field.get(AttributeKind.IsStatic) == "true") continue;
      const name: string = field.get(AttributeKind.Name); names.push(name);
      if (kind == "Pick" && !keys.includes(name)) continue;
      if (kind == "Omit" && keys.includes(name)) continue;
      let optional: string = field.get(AttributeKind.Optional) == "true" ? "true" : "false";
      if (kind == "Partial") optional = "true"; if (kind == "Required") optional = "false";
      let item: rc<AstNode> = new AstNode(NodeKind.InterfaceField, this.graph.modules[module].cached.result.ast.nodes[id].start, this.graph.modules[module].cached.result.ast.nodes[id].end);
      item.attributes.push(new AstAttribute(AttributeKind.Name, name));
      item.attributes.push(new AstAttribute(AttributeKind.Type, (kind == "Required" ? "$fieldreq$" : "$fieldof$") + name + "$" + source));
      item.attributes.push(new AstAttribute(AttributeKind.Optional, optional));
      if (kind == "Readonly" || field.get(AttributeKind.Readonly) == "true") item.attributes.push(new AstAttribute(AttributeKind.Readonly, "true"));
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(item);
      ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges.push(new AstEdge(EdgeRole.Fields, this.graph.modules[module].cached.result.ast.nodes.length - 1));
    }
    if (kind == "Pick") for (const name of keys) if (!names.includes(name)) this.report(module, id, "Pick<" + source + ">: '" + source + "' no tiene el campo '" + name + "'");
  }
  push(module: number, item: rc<AstNode>): number { ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(item); return this.graph.modules[module].cached.result.ast.nodes.length - 1; }
  nodeAt(module: number, id: number): rc<AstNode> { return this.graph.modules[module].cached.result.ast.nodes[id]; }
  // interface A extends B, C: A recibe una copia de los miembros de B y C (los suyos mandan), y a
  // partir de ahí es una interfaz como las demás: la cumple cualquier clase que tenga esos
  // miembros, lo diga o no (estatic_ts#535). class E extends Error recibe los de un error.
  inherit(module: number, id: number): void {
    const node: rc<AstNode> = this.nodeAt(module, id); if (node.get(AttributeKind.Extends) == "") return;
    const key: string = numberToString(module) + ":" + numberToString(id);
    if (this.active.has(key)) { this.report(module, id, "'" + node.get(AttributeKind.Name) + "' se extiende a sí misma"); return; }
    if (this.visited.has(key)) return; this.active.add(key);
    if (node.kind == NodeKind.ClassDeclaration) { if (!this.childClass(module, id)) this.errorClass(module, id); }
    else {
      let known: string[] = []; for (const edge of node.edges) if (edge.role == EdgeRole.Fields || edge.role == EdgeRole.Methods) known.push(this.nodeAt(module, edge.node).get(AttributeKind.Name));
      let added: AstEdge[] = []; let last: AstEdge[] = [];
      for (const attribute of node.attributes) if (attribute.name == AttributeKind.Extends) this.copyMembers(module, id, attribute.value, known, added, last);
      // Primero lo heredado y después lo propio, como en un objeto de TypeScript.
      for (const edge of node.edges) added.push(edge); for (const edge of last) added.push(edge);
      ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges = added;
    }
    this.active.delete(key); this.visited.add(key);
  }
  copyMembers(module: number, id: number, source: string, known: ref<string[]>, added: ref<AstEdge[]>, last: ref<AstEdge[]>): void {
    if (!this.shape(module, source)) { this.report(module, id, "'" + source + "' tiene que ser una interfaz, una clase o un tipo objeto con nombre"); return; }
    const where: number = this.foundModule; const base: rc<AstNode> = this.nodeAt(where, this.foundNode); const start: rc<ParserToken> = this.nodeAt(module, id).start; const end: rc<ParserToken> = this.nodeAt(module, id).end;
    const open: number = source.indexOf("<", 0);
    let params: string[] = []; let args: string[] = []; if (open > 0) args = topLevelArguments(source.slice(open + 1, source.length - 1));
    for (const edge of base.edges) if (edge.role == EdgeRole.TypeParameters) { params.push(this.nodeAt(where, edge.node).get(AttributeKind.Name)); if (args.length < params.length) args.push(this.nodeAt(where, edge.node).get(AttributeKind.Default)); }
    let seen: string[] = []; let repeated: string[] = [];
    for (const edge of base.edges) if (edge.role == EdgeRole.Methods) { const name: string = this.nodeAt(where, edge.node).get(AttributeKind.Name); if (seen.includes(name)) repeated.push(name); seen.push(name); }
    let inherited: string[] = [];
    // De una clase hija (--inheritance), también los métodos de sus padres; sus campos ya los tiene.
    let owners: number[] = []; let parts: AstEdge[] = []; for (const edge of base.edges) { owners.push(where); parts.push(edge); }
    let m: number = where; let up: rc<AstNode> = base; let steps: number = 0;
    while (up.kind == NodeKind.ClassDeclaration && this.graph.modules[m].inheritance && up.get(AttributeKind.Extends) != "" && steps < 64 && this.shape(m, up.get(AttributeKind.Extends)) && this.nodeAt(this.foundModule, this.foundNode).kind == NodeKind.ClassDeclaration) {
      m = this.foundModule; up = this.nodeAt(m, this.foundNode); steps = steps + 1;
      for (const edge of up.edges) if (edge.role == EdgeRole.Methods && !seen.includes(this.nodeAt(m, edge.node).get(AttributeKind.Name))) { seen.push(this.nodeAt(m, edge.node).get(AttributeKind.Name)); owners.push(m); parts.push(edge); }
    }
    for (let p: number = 0; p < parts.length; p = p + 1) {
      const edge: AstEdge = parts[p]; const from0: number = owners[p];
      if (edge.role != EdgeRole.Fields && edge.role != EdgeRole.Methods) continue;
      const member: rc<AstNode> = this.nodeAt(from0, edge.node); const name: string = member.get(AttributeKind.Name);
      if (name == "constructor" || member.get(AttributeKind.IsStatic) == "true" || known.includes(name)) continue;
      if (member.get(AttributeKind.Access) == "private" || member.get(AttributeKind.Access) == "protected") { this.report(module, id, "'" + source + "' tiene el miembro privado '" + name + "': una interfaz no puede extenderla"); continue; }
      inherited.push(name);
      if (edge.role == EdgeRole.Fields) {
        let item: rc<AstNode> = new AstNode(NodeKind.InterfaceField, start, end); item.attr(AttributeKind.Name, name); item.attr(AttributeKind.Type, "$fieldof$" + name + "$" + source);
        const optional: string = member.get(AttributeKind.Optional); item.attr(AttributeKind.Optional, optional == "" ? "false" : optional); if (member.get(AttributeKind.Readonly) == "true") item.attr(AttributeKind.Readonly, "true");
        const copied: number = this.push(module, item); if (optional == "rest") last.push(new AstEdge(EdgeRole.Fields, copied)); else added.push(new AstEdge(EdgeRole.Fields, copied));
        continue;
      }
      // El tipo de cada parámetro se pregunta al método de la base, así vale aunque sea de otro
      // módulo. Con parámetros de tipo propios o varias firmas se copia lo escrito.
      let own: string[] = []; for (const part of member.edges) if (part.role == EdgeRole.TypeParameters) own.push("");
      const written: boolean = own.length > 0 || repeated.includes(name); let method: rc<AstNode> = new AstNode(NodeKind.InterfaceMethod, start, end); method.attr(AttributeKind.Name, name);
      method.attr(AttributeKind.ReturnType, written ? replaceWords(member.get(AttributeKind.ReturnType), params, args) : "$returnof$" + name + "$" + source); let position: number = 0;
      for (const part of member.edges) {
        if (part.role != EdgeRole.TypeParameters && part.role != EdgeRole.Params) continue;
        const from: rc<AstNode> = this.nodeAt(from0, part.node); let copy: rc<AstNode> = new AstNode(from.kind, start, end);
        for (const attribute of from.attributes) {
          if (attribute.name == AttributeKind.Type) copy.attr(AttributeKind.Type, written ? replaceWords(attribute.value, params, args) : "$paramof$" + numberToString(position) + "$" + name + "$" + source);
          else if (attribute.name == AttributeKind.Constraint || attribute.name == AttributeKind.Default) copy.attr(attribute.name, replaceWords(attribute.value, params, args));
          else copy.attr(attribute.name, attribute.value);
        }
        if (part.role == EdgeRole.Params) position = position + 1; method.edge(part.role, this.push(module, copy));
      }
      added.push(new AstEdge(EdgeRole.Methods, this.push(module, method)));
    }
    for (const name of inherited) known.push(name);
  }
  // class B extends A con --inheritance (#535). B recibe una copia de la declaración de cada campo
  // heredado ($fieldof$…), en el orden del padre, para todo lo que recorre campos (spread, keyof,
  // JSON…); los métodos no se copian: el checker los busca en el padre. false: es extends Error.
  childClass(module: number, id: number): boolean {
    if (!this.graph.modules[module].inheritance) return false;
    const node: rc<AstNode> = this.nodeAt(module, id); const source: string = node.get(AttributeKind.Extends); const label: string = node.get(AttributeKind.Name);
    if (source == "Error" && this.findGlobal(module, "Error") && this.graph.prelude.includes(this.graph.modules[this.foundModule].file)) return false;
    if (!this.graph.modules[module].refObjects) { this.report(module, id, "E4505: '" + label + " extends " + source + "' necesita también --ref-objects\nayuda: compila con --inheritance --ref-objects, o añade \"refObjects\": true junto a \"inheritance\": true; con objetos que se copian, un " + label + " guardado como " + source + " perdería sus campos"); this.dropSuper(module, id); return true; }
    if (!this.shape(module, source) || this.nodeAt(this.foundModule, this.foundNode).kind != NodeKind.ClassDeclaration) { this.report(module, id, "E4506: '" + source + "' tiene que ser una clase declarada en el nivel superior de un módulo"); this.dropSuper(module, id); return true; }
    const where: number = this.foundModule; const at: number = this.foundNode; const base: rc<AstNode> = this.nodeAt(where, at);
    if (!this.graph.modules[where].refObjects) { this.report(module, id, "E4505: '" + source + "' es de un módulo sin --ref-objects y no se puede extender: sus objetos se copian (" + this.graph.modules[where].file + ")\nayuda: " + (this.graph.library != "" && this.graph.modules[where].file.startsWith(this.graph.library + "/") ? "" : "activa \"refObjects\": true en el estatic.config.json de esa librería, o ") + "guarda un '" + source + "' en un campo"); this.dropSuper(module, id); return true; }
    let own: string[] = []; let ownNodes: number[] = []; let methods: string[] = [];
    for (const edge of node.edges) { const name: string = this.nodeAt(module, edge.node).get(AttributeKind.Name); if (edge.role == EdgeRole.Methods) methods.push(name); if (edge.role == EdgeRole.Fields && this.nodeAt(module, edge.node).get(AttributeKind.IsStatic) != "true") { own.push(name); ownNodes.push(edge.node); } }
    const properties: string[] = this.propertyNames(module, id); let edges: AstEdge[] = []; let placed: number[] = [];
    for (const edge of node.edges) if (edge.role == EdgeRole.TypeParameters || edge.role == EdgeRole.Decorators) edges.push(edge);
    let inherited: number[] = [];
    for (const edge of base.edges) {
      if (edge.role == EdgeRole.Fields && this.nodeAt(where, edge.node).get(AttributeKind.IsStatic) != "true") inherited.push(edge.node);
      if (edge.role == EdgeRole.Methods && this.nodeAt(where, edge.node).get(AttributeKind.Name) == "constructor") for (const part of this.nodeAt(where, edge.node).edges) if (part.role == EdgeRole.Params && this.nodeAt(where, part.node).get(AttributeKind.ParameterProperty) == "true") inherited.push(part.node);
    }
    for (const from of inherited) {
      const field: rc<AstNode> = this.nodeAt(where, from); const name: string = field.get(AttributeKind.Name); const mine: number = own.indexOf(name);
      if (mine >= 0) { edges.push(new AstEdge(EdgeRole.Fields, ownNodes[mine])); placed.push(ownNodes[mine]); continue; }
      if (properties.includes(name)) continue;
      if (methods.includes(name)) { this.report(module, id, "E4506: '" + name + "' es un campo en '" + source + "' y un método en '" + label + "'"); continue; }
      let item: rc<AstNode> = this.make(module, id, NodeKind.ClassField); item.attr(AttributeKind.Name, name); item.attr(AttributeKind.Type, "$fieldof$" + name + "$" + source);
      for (const kept of [AttributeKind.Optional, AttributeKind.Readonly, AttributeKind.Access]) if (field.get(kept) != "") item.attr(kept, field.get(kept));
      edges.push(new AstEdge(EdgeRole.Fields, this.push(module, item)));
    }
    for (const edge of node.edges) if (edge.role != EdgeRole.TypeParameters && edge.role != EdgeRole.Decorators && !(edge.role == EdgeRole.Fields && placed.includes(edge.node))) edges.push(edge);
    ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges = edges;
    // Los métodos que se redefinen, en toda la cadena.
    for (const edge of edges) if (edge.role == EdgeRole.Methods) this.returnsThis(module, edge.node);
    let m: number = where; let n: number = at; let steps: number = 0;
    while (steps < 64) {
      const parent: rc<AstNode> = this.nodeAt(m, n);
      for (const edge of parent.edges) if (edge.role == EdgeRole.Methods) {
        this.returnsThis(m, edge.node); const name: string = this.nodeAt(m, edge.node).get(AttributeKind.Name); if (name == "constructor" || !methods.includes(name)) continue;
        this.softenDefaults(m, edge.node); for (const mine of edges) if (mine.role == EdgeRole.Methods && this.nodeAt(module, mine.node).get(AttributeKind.Name) == name) this.softenDefaults(module, mine.node);
      }
      const next: string = parent.get(AttributeKind.Extends); if (next == "" || !this.graph.modules[m].inheritance || !this.shape(m, next) || this.nodeAt(this.foundModule, this.foundNode).kind != NodeKind.ClassDeclaration) break;
      m = this.foundModule; n = this.foundNode; steps = steps + 1;
    }
    for (const edge of edges) if (edge.role == EdgeRole.Methods) {
      const method: rc<AstNode> = this.nodeAt(module, edge.node); let call: number = -1; if (method.get(AttributeKind.Name) == "constructor" && method.get(AttributeKind.IsStatic) != "true") call = this.constructorSuper(module, edge.node, label);
      this.replaceSuper(module, edge.node, call, method.get(AttributeKind.IsStatic) == "true" ? source : "");
    }
    for (const edge of edges) if (edge.role == EdgeRole.Fields) this.replaceSuper(module, edge.node, -1, "");
    return true;
  }
  propertyNames(module: number, id: number): string[] {
    let names: string[] = [];
    for (const edge of this.nodeAt(module, id).edges) if (edge.role == EdgeRole.Methods && this.nodeAt(module, edge.node).get(AttributeKind.Name) == "constructor") for (const part of this.nodeAt(module, edge.node).edges) if (part.role == EdgeRole.Params && this.nodeAt(module, part.node).get(AttributeKind.ParameterProperty) == "true") names.push(this.nodeAt(module, part.node).get(AttributeKind.Name));
    return names;
  }
  // La llamada a super(…) del constructor: una, como instrucción suya, y antes de usar this.
  constructorSuper(module: number, id: number, label: string): number {
    let body: number = -1; for (const edge of this.nodeAt(module, id).edges) if (edge.role == EdgeRole.Body) body = edge.node; if (body < 0) return -1; let found: number = -1;
    for (const edge of this.nodeAt(module, body).edges) {
      const statement: rc<AstNode> = this.nodeAt(module, edge.node); let call: number = -1; for (const part of statement.edges) if (statement.kind == NodeKind.ExpressionStatement && part.role == EdgeRole.Expression) call = part.node;
      if (call >= 0 && this.nodeAt(module, call).kind == NodeKind.CallExpression && this.nodeAt(module, call).get(AttributeKind.Callee) == "super") {
        if (found >= 0) this.report(module, edge.node, "E4506: super(…) solo se llama una vez"); if (found == -1 && this.usesThis(module, call)) this.report(module, edge.node, "E4506: no se puede usar 'this' antes de que termine super(…)"); found = found == -1 ? call : -2; continue;
      }
      if (found == -1 && this.usesThis(module, edge.node)) { this.report(module, edge.node, "E4506: el constructor de '" + label + "' tiene que llamar a super(…) antes de usar 'this'"); return -2; }
    }
    if (found == -1) this.report(module, id, "E4506: el constructor de '" + label + "' tiene que llamar a super(…): es una clase hija\nayuda: escríbelo como instrucción del constructor, no dentro de un if ni de una expresión"); return found == -1 ? -2 : found;
  }
  // super(…) y super.m(…) pasan a ser llamadas sobre this con el nombre "$super." y "$super.m",
  // que nadie puede escribir; en un método static, super.m() es Padre.m().
  replaceSuper(module: number, id: number, constructorCall: number, statics: string): void {
    const node: rc<AstNode> = this.nodeAt(module, id); if (node.kind == NodeKind.ClassDeclaration) return;
    if (node.kind == NodeKind.CallExpression && node.get(AttributeKind.Callee) == "super") {
      if (id != constructorCall && constructorCall != -2) this.report(module, id, "E4506: super(…) solo se llama como instrucción del constructor de una clase hija");
      let call: rc<AstNode> = this.make(module, id, NodeKind.MemberCallExpression); call.attr(AttributeKind.Optional, "false"); call.attr(AttributeKind.Method, "$super."); call.edge(EdgeRole.Object, this.identifier(module, id, "this"));
      for (const edge of node.edges) call.edge(edge.role, edge.node); ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes[id] = call;
    } else for (const edge of node.edges) {
      const inner: rc<AstNode> = this.nodeAt(module, edge.node); if (inner.kind != NodeKind.IdentifierExpression || inner.get(AttributeKind.Name) != "super") continue;
      if (edge.role != EdgeRole.Object || node.kind != NodeKind.MemberCallExpression) { this.report(module, id, "E4506: 'super' solo sirve para super(…) y super.metodo(…)\nayuda: los campos heredados se leen con this"); }
      const open: number = statics.indexOf("<", 0); let word: rc<AstNode> = new AstNode(NodeKind.IdentifierExpression, inner.start, inner.end); word.attr(AttributeKind.Name, statics == "" ? "this" : open > 0 ? statics.slice(0, open) : statics);
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes[edge.node] = word;
      if (statics == "" && node.kind == NodeKind.MemberCallExpression) { ownNode(this.graph, module, id); for (let k: number = 0; k < node.attributes.length; k = k + 1) if (this.graph.modules[module].cached.result.ast.nodes[id].attributes[k].name == AttributeKind.Method) this.graph.modules[module].cached.result.ast.nodes[id].attributes[k].value = "$super." + node.get(AttributeKind.Method); }
    }
    for (const edge of this.nodeAt(module, id).edges) this.replaceSuper(module, edge.node, constructorCall, statics);
  }
  // Un método sin tipo de retorno que solo hace `return this` devuelve this: en un hijo, el hijo.
  returnsThis(module: number, id: number): void {
    const method: rc<AstNode> = this.nodeAt(module, id); if (method.get(AttributeKind.ReturnType) != "" || method.get(AttributeKind.IsStatic) == "true" || method.get(AttributeKind.Async) == "true") return;
    let pending: number[] = []; for (const edge of method.edges) if (edge.role == EdgeRole.Body) pending.push(edge.node); let count: number = 0;
    for (let at: number = 0; at < pending.length; at = at + 1) {
      const node: rc<AstNode> = this.nodeAt(module, pending[at]); if (isCallableNodeKind(node.kind) || node.kind == NodeKind.ClassDeclaration) continue;
      if (node.kind == NodeKind.ReturnStatement) { if (node.edges.length != 1 || this.nodeAt(module, node.edges[0].node).kind != NodeKind.IdentifierExpression || this.nodeAt(module, node.edges[0].node).get(AttributeKind.Name) != "this") return; count = count + 1; }
      for (const edge of node.edges) pending.push(edge.node);
    }
    if (count == 0) return; ownNode(this.graph, module, id);
    for (let k: number = 0; k < method.attributes.length; k = k + 1) if (this.graph.modules[module].cached.result.ast.nodes[id].attributes[k].name == AttributeKind.ReturnType) this.graph.modules[module].cached.result.ast.nodes[id].attributes[k].value = "this";
  }
  // m(x: T = v) redefinido: en JavaScript el valor por defecto lo pone el método que se ejecuta, no
  // el que ve quien llama. Pasa a ser m($x?: T) { let x: T = $x ?? v; … }.
  softenDefaults(module: number, id: number): void {
    const method: rc<AstNode> = this.nodeAt(module, id); let body: number = -1; for (const edge of method.edges) if (edge.role == EdgeRole.Body) body = edge.node; if (body < 0) return; let added: AstEdge[] = [];
    for (const edge of method.edges) if (edge.role == EdgeRole.Params) {
      const old: rc<AstNode> = this.nodeAt(module, edge.node); let value: number = -1; for (const part of old.edges) if (part.role == EdgeRole.DefaultValue) value = part.node; if (value < 0) continue;
      const name: string = old.get(AttributeKind.Name); let text: string = old.get(AttributeKind.Type); if (text.startsWith("$valueof$")) { text = this.nodeAt(module, value).kind == NodeKind.LiteralExpression ? this.nodeAt(module, value).get(AttributeKind.LiteralType) : ""; if (!["string", "number", "boolean"].includes(text)) { this.report(module, edge.node, "E4506: el parámetro '" + name + "' de un método que se redefine necesita tipo\nayuda: escribe " + name + ": Tipo = …"); continue; } }
      let parameter: rc<AstNode> = new AstNode(NodeKind.Parameter, old.start, old.end); parameter.attr(AttributeKind.Name, "$" + name); parameter.attr(AttributeKind.Type, text); parameter.attr(AttributeKind.Variadic, "false"); parameter.attr(AttributeKind.Optional, "true");
      let choice: rc<AstNode> = new AstNode(NodeKind.BinaryExpression, old.start, old.end); choice.attr(AttributeKind.Operator, "??"); choice.edge(EdgeRole.Left, this.identifier(module, edge.node, "$" + name)); choice.edge(EdgeRole.Right, value);
      let variable: rc<AstNode> = new AstNode(NodeKind.VariableDeclaration, old.start, old.end); variable.attr(AttributeKind.Name, name); variable.attr(AttributeKind.Mutable, "true"); variable.attr(AttributeKind.DeclaredType, text); variable.edge(EdgeRole.Initializer, this.push(module, choice));
      added.push(new AstEdge(EdgeRole.Statements, this.push(module, variable))); ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes[edge.node] = parameter;
    }
    if (added.length == 0) return; for (const edge of this.nodeAt(module, body).edges) added.push(edge);
    ownNode(this.graph, module, body); this.graph.modules[module].cached.result.ast.nodes[body].edges = added;
  }
  // class E extends Error: name, message, cause y toString(), y super(mensaje, { cause }) los rellena.
  // No hay clase base: E es una clase como las demás que tiene lo que pide la interfaz Error.
  errorClass(module: number, id: number): void {
    const node: rc<AstNode> = this.nodeAt(module, id); const base: string = node.get(AttributeKind.Extends);
    if (base != "Error" || !this.findGlobal(module, "Error") || !this.graph.prelude.includes(this.graph.modules[this.foundModule].file)) {
      this.report(module, id, "E4504: Una clase solo puede extender Error, no '" + base + "'\nayuda: para compartir un contrato usa una interfaz (la clase la cumple con tener sus miembros); para compartir código, guarda un '" + base + "' en un campo" + (this.graph.modules[module].inheritance ? "" : "; o activa la herencia entre clases con --inheritance --ref-objects (\"compiler\": { \"inheritance\": true, \"refObjects\": true })")); this.dropSuper(module, id); return;
    }
    this.constructorNode = -1; let names: string[] = []; for (const edge of node.edges) if (edge.role == EdgeRole.Fields || edge.role == EdgeRole.Methods) names.push(this.nodeAt(module, edge.node).get(AttributeKind.Name));
    let edges: AstEdge[] = []; for (const edge of node.edges) if (edge.role == EdgeRole.TypeParameters || edge.role == EdgeRole.Decorators) edges.push(edge);
    if (!names.includes("name")) edges.push(new AstEdge(EdgeRole.Fields, this.field(module, id, "name", "string", this.literal(module, id, "Error"))));
    if (!names.includes("message")) edges.push(new AstEdge(EdgeRole.Fields, this.field(module, id, "message", "string", this.literal(module, id, ""))));
    if (!names.includes("cause")) edges.push(new AstEdge(EdgeRole.Fields, this.field(module, id, "cause", "Error | undefined", this.identifier(module, id, "undefined"))));
    for (const edge of node.edges) if (edge.role != EdgeRole.TypeParameters && edge.role != EdgeRole.Decorators) edges.push(edge);
    if (!names.includes("constructor")) {
      let method: rc<AstNode> = new AstNode(NodeKind.ClassMethod, node.start, node.end); method.attr(AttributeKind.Name, "constructor"); method.attr(AttributeKind.ReturnType, "void");
      method.edge(EdgeRole.Params, this.parameter(module, id, "message", "string")); method.edge(EdgeRole.Params, this.parameter(module, id, "options", "ErrorOptions"));
      let body: rc<AstNode> = new AstNode(NodeKind.BlockStatement, node.start, node.end); for (const statement of this.fill(module, id, [this.identifier(module, id, "message"), this.identifier(module, id, "options")])) body.edge(EdgeRole.Statements, statement);
      method.edge(EdgeRole.Body, this.push(module, body)); edges.push(new AstEdge(EdgeRole.Methods, this.push(module, method)));
    } else for (const edge of node.edges) if (edge.role == EdgeRole.Methods && this.nodeAt(module, edge.node).get(AttributeKind.Name) == "constructor") this.superCall(module, edge.node);
    if (!names.includes("toString")) {
      let method: rc<AstNode> = new AstNode(NodeKind.ClassMethod, node.start, node.end); method.attr(AttributeKind.Name, "toString"); method.attr(AttributeKind.ReturnType, "string");
      let result: rc<AstNode> = new AstNode(NodeKind.ReturnStatement, node.start, node.end); result.edge(EdgeRole.Value, this.call(module, id, "__errorText", [this.member(module, id, "name"), this.member(module, id, "message")]));
      let body: rc<AstNode> = new AstNode(NodeKind.BlockStatement, node.start, node.end); body.edge(EdgeRole.Statements, this.push(module, result));
      method.edge(EdgeRole.Body, this.push(module, body)); edges.push(new AstEdge(EdgeRole.Methods, this.push(module, method)));
    }
    ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges = edges; this.dropSuper(module, id);
  }
  // super(mensaje, opciones) → { this.message = …; this.cause = …; }
  superCall(module: number, id: number): void {
    this.constructorNode = id;
    let body: number = -1; for (const edge of this.nodeAt(module, id).edges) if (edge.role == EdgeRole.Body) body = edge.node; if (body < 0) return;
    let found: boolean = false;
    for (const edge of this.nodeAt(module, body).edges) {
      const statement: rc<AstNode> = this.nodeAt(module, edge.node); let call: number = -1; for (const part of statement.edges) if (statement.kind == NodeKind.ExpressionStatement && part.role == EdgeRole.Expression) call = part.node;
      if (call < 0 || this.nodeAt(module, call).kind != NodeKind.CallExpression || this.nodeAt(module, call).get(AttributeKind.Callee) != "super") { if (!found && this.usesThis(module, edge.node)) this.report(module, edge.node, "En una clase que extiende Error no se puede usar 'this' antes de super(…)"); continue; }
      if (found) { this.report(module, edge.node, "super(…) solo se llama una vez"); continue; } found = true;
      let args: number[] = []; for (const part of this.nodeAt(module, call).edges) if (part.role == EdgeRole.Args) args.push(part.node);
      if (args.length > 2) this.report(module, edge.node, "super(…) de Error recibe como mucho un mensaje y { cause }");
      let block: rc<AstNode> = new AstNode(NodeKind.BlockStatement, statement.start, statement.end); for (const item of this.fill(module, edge.node, args)) block.edge(EdgeRole.Statements, item);
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes[edge.node] = block;
    }
    if (!found) this.report(module, id, "El constructor de una clase que extiende Error tiene que empezar llamando a super(mensaje)");
  }
  usesThis(module: number, id: number): boolean {
    const node: rc<AstNode> = this.nodeAt(module, id); if (node.kind == NodeKind.IdentifierExpression && node.get(AttributeKind.Name) == "this") return true;
    for (const edge of node.edges) if (this.usesThis(module, edge.node)) return true; return false;
  }
  // Los super que quedan no tienen a quién llamar: un error claro en vez de «no existe 'super'».
  dropSuper(module: number, id: number): void {
    const node: rc<AstNode> = this.nodeAt(module, id); const reported: boolean = this.nodeAt(module, id).kind == NodeKind.ClassDeclaration && node.get(AttributeKind.Extends) != "Error";
    let pending: number[] = [id];
    for (let at: number = 0; at < pending.length; at = at + 1) {
      const inner: rc<AstNode> = this.nodeAt(module, pending[at]); if (inner.kind == NodeKind.ClassDeclaration && pending[at] != id) continue;
      const word: boolean = inner.get(AttributeKind.Callee) == "super" || (inner.kind == NodeKind.IdentifierExpression && inner.get(AttributeKind.Name) == "super");
      if (word) {
        if (!reported) this.report(module, pending[at], "'super' solo sirve para llamar a super(mensaje) como instrucción del constructor");
        let none: rc<AstNode> = new AstNode(NodeKind.IdentifierExpression, inner.start, inner.end); none.attr(AttributeKind.Name, "undefined"); ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes[pending[at]] = none; continue;
      }
      for (const edge of inner.edges) pending.push(edge.node);
    }
  }
  fill(module: number, id: number, args: number[]): number[] {
    return [this.assign(module, id, "message", this.call(module, id, "__errorMessage", args.length > 0 ? [args[0]] : [])), this.assign(module, id, "cause", this.causeOf(module, id, args.length > 1 ? args[1] : -1))];
  }
  // ¿Es un parámetro del constructor con un tipo propio? "true" si además puede faltar, "" si no lo es.
  ownOptions(module: number, id: number, name: string): string {
    if (this.constructorNode < 0) return "";
    for (const edge of this.nodeAt(module, this.constructorNode).edges) if (edge.role == EdgeRole.Params) {
      const parameter: rc<AstNode> = this.nodeAt(module, edge.node); const text: string = parameter.get(AttributeKind.Type); if (parameter.get(AttributeKind.Name) != name || text.startsWith("ErrorOptions") || text == "") continue;
      return parameter.get(AttributeKind.Optional) == "true" || text.endsWith("undefined") ? "true" : "false";
    }
    return "";
  }
  // { cause: e } da e; unas opciones con su propio tipo, opciones?.cause.
  causeOf(module: number, id: number, options: number): number {
    if (options < 0) return this.identifier(module, id, "undefined"); const node: rc<AstNode> = this.nodeAt(module, options);
    if (node.kind == NodeKind.IdentifierExpression && this.ownOptions(module, id, node.get(AttributeKind.Name)) != "") { let item: rc<AstNode> = this.make(module, id, NodeKind.MemberExpression); item.attr(AttributeKind.Optional, this.ownOptions(module, id, node.get(AttributeKind.Name))); item.attr(AttributeKind.Member, "cause"); item.edge(EdgeRole.Object, options); return this.push(module, item); }
    if (node.kind == NodeKind.ObjectLiteralExpression && node.edges.length == 1) { const property: rc<AstNode> = this.nodeAt(module, node.edges[0].node); if (property.kind == NodeKind.ObjectProperty && property.get(AttributeKind.Key) == "cause") for (const edge of property.edges) if (edge.role == EdgeRole.Value) return edge.node; }
    return this.call(module, id, "__errorCause", [options]);
  }
  make(module: number, id: number, kind: NodeKind): rc<AstNode> { return new AstNode(kind, this.nodeAt(module, id).start, this.nodeAt(module, id).end); }
  identifier(module: number, id: number, name: string): number { let item: rc<AstNode> = this.make(module, id, NodeKind.IdentifierExpression); item.attr(AttributeKind.Name, name); return this.push(module, item); }
  literal(module: number, id: number, value: string): number { let item: rc<AstNode> = this.make(module, id, NodeKind.LiteralExpression); item.attr(AttributeKind.LiteralType, "string"); item.attr(AttributeKind.Value, value); return this.push(module, item); }
  member(module: number, id: number, name: string): number { let item: rc<AstNode> = this.make(module, id, NodeKind.MemberExpression); item.attr(AttributeKind.Optional, "false"); item.attr(AttributeKind.Member, name); item.edge(EdgeRole.Object, this.identifier(module, id, "this")); return this.push(module, item); }
  call(module: number, id: number, name: string, args: number[]): number { let item: rc<AstNode> = this.make(module, id, NodeKind.CallExpression); item.attr(AttributeKind.Callee, name); for (const arg of args) item.edge(EdgeRole.Args, arg); return this.push(module, item); }
  assign(module: number, id: number, name: string, value: number): number {
    let item: rc<AstNode> = this.make(module, id, NodeKind.AssignmentExpression); item.edge(EdgeRole.Target, this.member(module, id, name)); item.edge(EdgeRole.Value, value); const assigned: number = this.push(module, item);
    let statement: rc<AstNode> = this.make(module, id, NodeKind.ExpressionStatement); statement.edge(EdgeRole.Expression, assigned); return this.push(module, statement);
  }
  field(module: number, id: number, name: string, text: string, value: number): number { let item: rc<AstNode> = this.make(module, id, NodeKind.ClassField); item.attr(AttributeKind.Name, name); item.attr(AttributeKind.Type, text); item.edge(EdgeRole.DefaultValue, value); return this.push(module, item); }
  parameter(module: number, id: number, name: string, text: string): number { let item: rc<AstNode> = this.make(module, id, NodeKind.Parameter); item.attr(AttributeKind.Name, name); item.attr(AttributeKind.Type, text); item.attr(AttributeKind.Variadic, "false"); item.attr(AttributeKind.Optional, "true"); return this.push(module, item); }
  // #226: { [K in claves]: valor } con la especificación claves~modificadores~valor.
  // Con keyof X (homomórfico) cada campo hereda opcional y readonly de X salvo que
  // los modificadores digan otra cosa (dígitos: 0 igual, 1 añade, 2 quita).
  // Las claves de un enum o de un alias de literales ([K in Estado]); [] si no lo es.
  keyNames(module: number, name: string, depth: number = 0): string[] {
    if (depth > 64) return [];
    const keyId: string = "keys:" + numberToString(module) + ":" + name;
    if (this.active.has(keyId)) return [];
    this.active.add(keyId);
    let keys: string[] = [];
    if (name.startsWith("$lit:string=")) { for (const part of name.split("|")) if (part.trim().startsWith("$lit:string=")) keys.push(part.trim().slice(12, part.trim().length)); this.active.delete(keyId); return keys; }
    if (!this.find(module, name)) { this.active.delete(keyId); return []; } const where: number = this.foundModule; const node: rc<AstNode> = this.nodeAt(where, this.foundNode);
    if (node.kind == NodeKind.TypeAliasDeclaration) { const res: string[] = this.keyNames(where, node.get(AttributeKind.Type).trim(), depth + 1); this.active.delete(keyId); return res; }
    if (node.kind != NodeKind.EnumDeclaration) { this.active.delete(keyId); return []; }
    for (const edge of node.edges) if (edge.role == EdgeRole.Members) for (const inner of this.nodeAt(where, edge.node).edges) if (inner.role == EdgeRole.Value) keys.push(this.nodeAt(where, inner.node).get(AttributeKind.Value));
    this.active.delete(keyId);
    return keys;
  }
  mapped(module: number, id: number, spec: string): void {
    const pieces: string[] = spec.split("~"); if (pieces.length < 3) return;
    const keysText: string = pieces[0].trim(); const mods: string = pieces[1]; let value: string = pieces[2];
    for (let at: number = 3; at < pieces.length; at = at + 1) value = value + "~" + pieces[at];
    let names: string[] = []; let optionals: boolean[] = []; let readonlys: boolean[] = [];
    if (keysText.startsWith("keyof<") && keysText.endsWith(">")) {
      const source: string = keysText.slice(6, keysText.length - 1);
      if (!this.shape(module, source)) { this.report(module, id, "keyof " + source + " en un mapped type: '" + source + "' tiene que ser una interfaz, una clase o un tipo objeto con nombre"); return; }
      const where: number = this.foundModule; const at: number = this.foundNode;
      for (const edge of this.graph.modules[where].cached.result.ast.nodes[at].edges) if (edge.role == EdgeRole.Fields) {
        const field: rc<AstNode> = this.graph.modules[where].cached.result.ast.nodes[edge.node]; if (field.get(AttributeKind.IsStatic) == "true") continue;
        names.push(field.get(AttributeKind.Name)); optionals.push(field.get(AttributeKind.Optional) == "true"); readonlys.push(field.get(AttributeKind.Readonly) == "true");
      }
    } else if (this.keyNames(module, keysText).length > 0) { for (const name of this.keyNames(module, keysText)) { names.push(name); optionals.push(false); readonlys.push(false); } }
    else {
      for (const part of keysText.split("|")) {
        const key: string = part.trim();
        if (!key.startsWith("$lit:string=")) { this.report(module, id, "Las claves de un mapped type tienen que ser keyof T o literales de string (\"a\" | \"b\")"); return; }
        names.push(key.slice(12, key.length)); optionals.push(false); readonlys.push(false);
      }
    }
    for (let at: number = 0; at < names.length; at = at + 1) {
      const optional: boolean = mods.charAt(1) == "1" ? true : mods.charAt(1) == "2" ? false : optionals[at];
      const fixed: boolean = mods.charAt(0) == "1" ? true : mods.charAt(0) == "2" ? false : readonlys[at];
      let item: rc<AstNode> = new AstNode(NodeKind.InterfaceField, this.graph.modules[module].cached.result.ast.nodes[id].start, this.graph.modules[module].cached.result.ast.nodes[id].end);
      item.attributes.push(new AstAttribute(AttributeKind.Name, names[at]));
      item.attributes.push(new AstAttribute(AttributeKind.Type, mappedValue(value, names[at], mods.charAt(1) == "2")));
      item.attributes.push(new AstAttribute(AttributeKind.Optional, optional ? "true" : "false"));
      if (fixed) item.attributes.push(new AstAttribute(AttributeKind.Readonly, "true"));
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(item);
      ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges.push(new AstEdge(EdgeRole.Fields, this.graph.modules[module].cached.result.ast.nodes.length - 1));
    }
  }
  // #226: Alias<Args> con un alias genérico cuyo cuerpo es un mapped type
  // ($mapped<…>) se sustituye por una interfaz derivada en el módulo que lo usa.
  instantiateMapped(module: number, text: string, token: rc<ParserToken>): string {
    let result: string = text; let from: number = 0;
    while (from < result.length) {
      const open: number = result.indexOf("<", from); if (open < 0) break;
      let start: number = open; while (start > 0 && wordChar(result.charCodeAt(start - 1))) start = start - 1;
      const name: string = result.slice(start, open); let depth: number = 0; let close: number = -1;
      for (let at: number = open; at < result.length && close < 0; at = at + 1) { const code: number = result.charCodeAt(at); if (code == 60) depth = depth + 1; else if (code == 62 && result.charCodeAt(at - 1) != 61) { depth = depth - 1; if (depth == 0) close = at; } }
      if (name == "" || close < 0 || !this.find(module, name)) { from = open + 1; continue; }
      const where: number = this.foundModule; const at: number = this.foundNode; const alias: rc<AstNode> = this.graph.modules[where].cached.result.ast.nodes[at];
      const body: string = alias.get(AttributeKind.Type);
      if (alias.kind != NodeKind.TypeAliasDeclaration || !body.startsWith("$mapped<") || !body.endsWith(">")) { from = open + 1; continue; }
      let params: string[] = []; for (const edge of alias.edges) if (edge.role == EdgeRole.TypeParameters) params.push(this.graph.modules[where].cached.result.ast.nodes[edge.node].get(AttributeKind.Name));
      const args: string[] = topLevelArguments(this.instantiateMapped(module, result.slice(open + 1, close), token));
      let spec: string = body.slice(8, body.length - 1);
      for (let p: number = 0; p < params.length && p < args.length; p = p + 1) spec = replaceWord(spec, params[p], args[p]);
      const derived: string = this.mappedInterface(module, spec, token);
      result = result.slice(0, start) + derived + result.slice(close + 1, result.length); from = start + derived.length;
    }
    return result;
  }
  // La interfaz "Mapped" de esa especificación en el módulo (la misma especificación, el mismo nombre).
  mappedInterface(module: number, spec: string, token: rc<ParserToken>): string {
    const key: string = "Mapped#" + spec + "#"; let h1: number = 0; let h2: number = 2166136261;
    for (let at: number = 0; at < key.length; at = at + 1) { const ch: number = key.charCodeAt(at); h1 = (h1 * 31 + ch) % 4294967296; h2 = (((h2 ^ ch) >>> 0) * 16777619) % 4294967296; }
    if (h1 < 0) h1 = h1 + 4294967296; if (h2 < 0) h2 = h2 + 4294967296;
    const name: string = "__Mapped_" + numberToString(h1) + "_" + numberToString(h2);
    const root: number = this.graph.modules[module].cached.result.ast.root;
    for (const edge of this.graph.modules[module].cached.result.ast.nodes[root].edges) {
      const existing = this.graph.modules[module].cached.result.ast.nodes[edge.node];
      if (existing.get(AttributeKind.Name) == name && existing.get(AttributeKind.Underlying) == key) return name;
    }
    let declaration: rc<AstNode> = new AstNode(NodeKind.InterfaceDeclaration, token, token);
    declaration.attributes.push(new AstAttribute(AttributeKind.Name, name)); declaration.attributes.push(new AstAttribute(AttributeKind.Underlying, key));
    ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(declaration);
    ownNode(this.graph, module, root); this.graph.modules[module].cached.result.ast.nodes[root].edges.push(new AstEdge(EdgeRole.Statements, this.graph.modules[module].cached.result.ast.nodes.length - 1));
    return name;
  }
  // resto = { c: fuente.c, … }: el literal marcado con la fuente toma los campos del Omit.
  rest(module: number, id: number): void {
    for (const edge of this.graph.modules[module].cached.result.ast.nodes[id].edges) if (edge.role == EdgeRole.Properties) return;
    if (!this.find(module, this.graph.modules[module].cached.result.ast.nodes[id].get(AttributeKind.DeclaredType))) return;
    const where: number = this.foundModule; const at: number = this.foundNode; this.expand(where, at);
    const source: string = this.graph.modules[module].cached.result.ast.nodes[id].get(AttributeKind.Underlying);
    // De un objeto dinámico: una copia sin las claves del patrón (Pattern las guarda).
    if (this.graph.modules[where].cached.result.ast.nodes[at].kind == NodeKind.TypeAliasDeclaration) {
      const first: rc<ParserToken> = this.graph.modules[module].cached.result.ast.nodes[id].start; const last: rc<ParserToken> = this.graph.modules[module].cached.result.ast.nodes[id].end; const taken: string[] = this.graph.modules[where].cached.result.ast.nodes[at].get(AttributeKind.Underlying).split("#");
      let whole: rc<AstNode> = new AstNode(NodeKind.IdentifierExpression, first, last); whole.attributes.push(new AstAttribute(AttributeKind.Name, source)); ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(whole);
      let spread: rc<AstNode> = new AstNode(NodeKind.SpreadElement, first, last); spread.edges.push(new AstEdge(EdgeRole.Expression, this.graph.modules[module].cached.result.ast.nodes.length - 1)); this.graph.modules[module].cached.result.ast.nodes.push(spread);
      ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges.push(new AstEdge(EdgeRole.Properties, this.graph.modules[module].cached.result.ast.nodes.length - 1)); this.graph.modules[module].cached.result.ast.nodes[id].attributes.push(new AstAttribute(AttributeKind.Pattern, taken[2])); return;
    }
    let fields: string[] = []; for (const edge of this.graph.modules[where].cached.result.ast.nodes[at].edges) if (edge.role == EdgeRole.Fields) fields.push(this.graph.modules[where].cached.result.ast.nodes[edge.node].get(AttributeKind.Name));
    for (const name of fields) {
      const start: rc<ParserToken> = this.graph.modules[module].cached.result.ast.nodes[id].start; const end: rc<ParserToken> = this.graph.modules[module].cached.result.ast.nodes[id].end;
      let object: rc<AstNode> = new AstNode(NodeKind.IdentifierExpression, start, end); object.attributes.push(new AstAttribute(AttributeKind.Name, source));
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(object); const objectId: number = this.graph.modules[module].cached.result.ast.nodes.length - 1;
      let member: rc<AstNode> = new AstNode(NodeKind.MemberExpression, start, end); member.attributes.push(new AstAttribute(AttributeKind.Optional, "false"));
      member.attributes.push(new AstAttribute(AttributeKind.Member, name)); member.edges.push(new AstEdge(EdgeRole.Object, objectId));
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(member); const memberId: number = this.graph.modules[module].cached.result.ast.nodes.length - 1;
      let property: rc<AstNode> = new AstNode(NodeKind.ObjectProperty, start, end); property.attributes.push(new AstAttribute(AttributeKind.Key, name)); property.edges.push(new AstEdge(EdgeRole.Value, memberId));
      ownModule(this.graph, module); this.graph.modules[module].cached.result.ast.nodes.push(property);
      ownNode(this.graph, module, id); this.graph.modules[module].cached.result.ast.nodes[id].edges.push(new AstEdge(EdgeRole.Properties, this.graph.modules[module].cached.result.ast.nodes.length - 1));
    }
  }
  abstractParts(module: number, id: number): void {
    const node: rc<AstNode> = this.nodeAt(module, id); const allowed: boolean = this.graph.modules[module].inheritance;
    if (node.get(AttributeKind.Abstract) == "true") { if (!allowed) this.report(module, id, "E4507: 'abstract class' necesita --inheritance\nayuda: compila con --inheritance --ref-objects, o usa una interfaz: la clase la cumple con tener sus miembros"); return; }
    for (const edge of node.edges) if (this.nodeAt(module, edge.node).get(AttributeKind.Abstract) == "true") this.report(module, edge.node, "E4507: '" + this.nodeAt(module, edge.node).get(AttributeKind.Name) + "' es abstract y su clase no\nayuda: escribe abstract class " + node.get(AttributeKind.Name));
  }
  run(): void {
    // #226: primero los usos de alias con mapped types (crean interfaces "Mapped").
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) {
      if (!this.graph.modules[m].cached.result.success) continue;
      const count: number = this.graph.modules[m].cached.result.ast.nodes.length;
      for (let at: number = 0; at < count; at = at + 1) {
        const kind: NodeKind = this.graph.modules[m].cached.result.ast.nodes[at].kind;
        for (let k: number = 0; k < this.graph.modules[m].cached.result.ast.nodes[at].attributes.length; k = k + 1) {
          const name: AttributeKind = this.graph.modules[m].cached.result.ast.nodes[at].attributes[k].name;
          if (!(name == AttributeKind.DeclaredType || name == AttributeKind.Type || name == AttributeKind.ReturnType || name == AttributeKind.Constraint || name == AttributeKind.TargetType || name == AttributeKind.TypeArgument || name == AttributeKind.Payload || name == AttributeKind.Extends || name == AttributeKind.Implements || (name == AttributeKind.Default && kind == NodeKind.TypeParameter) || (name == AttributeKind.Underlying && kind == NodeKind.InterfaceDeclaration))) continue;
          const text: string = this.graph.modules[m].cached.result.ast.nodes[at].attributes[k].value;
          if (text.indexOf("<", 0) < 0 || kind == NodeKind.TypeAliasDeclaration && text.startsWith("$mapped<")) continue;
          const expanded: string = this.instantiateMapped(m, text, this.graph.modules[m].cached.result.ast.nodes[at].start);
          if (expanded != text) { ownNode(this.graph, m, at); this.graph.modules[m].cached.result.ast.nodes[at].attributes[k].value = expanded; }
        }
      }
    }
    for (let m: number = 0; m < this.graph.modules.length; m = m + 1) {
      if (!this.graph.modules[m].cached.result.success) continue;
      const count: number = this.graph.modules[m].cached.result.ast.nodes.length;
      for (let at: number = 0; at < count; at = at + 1) {
        const node: rc<AstNode> = this.graph.modules[m].cached.result.ast.nodes[at];
        if (node.kind == NodeKind.InterfaceDeclaration && node.get(AttributeKind.Underlying) != "") this.expand(m, at);
        else if ((node.kind == NodeKind.InterfaceDeclaration || node.kind == NodeKind.ClassDeclaration) && node.get(AttributeKind.Extends) != "") this.inherit(m, at);
        else if (node.kind == NodeKind.ObjectLiteralExpression && node.get(AttributeKind.Underlying) != "") this.rest(m, at);
        if (node.kind == NodeKind.ClassDeclaration) this.abstractParts(m, at);
      }
    }
  }
}
// Devuelve el grafo con los campos añadidos (y sus diagnósticos en graph.diagnostics).
export function expandDerivedTypes(graph: ModuleGraph): ModuleGraph {
  let expander: DerivedExpander = new DerivedExpander(graph); expander.run(); return expander.graph;
}

function wordChar(code: number): boolean { return code >= 128 || (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code == 95 || code == 36; }
// `word` como identificador completo → `replacement`.
function replaceWord(text: string, word: string, replacement: string): string {
  // Tramos entre apariciones, sin copiar carácter a carácter.
  if (word == "") return text;
  let parts: string[] = []; let start: number = 0; let at: number = text.indexOf(word, 0);
  while (at >= 0) {
    const end: number = at + word.length;
    if ((at == 0 || !wordChar(text.charCodeAt(at - 1))) && (end >= text.length || !wordChar(text.charCodeAt(end)))) { parts.push(text.slice(start, at)); parts.push(replacement); start = end; at = text.indexOf(word, end); }
    else at = text.indexOf(word, at + 1);
  }
  if (start == 0) return text;
  parts.push(text.slice(start, text.length)); return parts.join("");
}
function replaceWords(text: string, words: string[], replacements: string[]): string { let result: string = text; for (let at: number = 0; at < words.length; at = at + 1) result = replaceWord(result, words[at], replacements[at]); return result; }
// Argumentos de tipo separados por comas de primer nivel.
function topLevelArguments(text: string): string[] {
  let result: string[] = []; let depth: number = 0; let start: number = 0;
  for (let at: number = 0; at < text.length; at = at + 1) {
    const code: number = text.charCodeAt(at);
    if (code == 60 || code == 40 || code == 91) depth = depth + 1; else if ((code == 62 && (at == 0 || text.charCodeAt(at - 1) != 61)) || code == 41 || code == 93) depth = depth - 1;
    else if (code == 44 && depth == 0) { result.push(text.slice(start, at).trim()); start = at + 1; }
  }
  result.push(text.slice(start, text.length).trim()); return result;
}
// El tipo del campo `name`: X[$key$] → el tipo de ese campo en X ($fieldof$/$fieldreq$),
// y la clave suelta ($key$) → el literal de string con el nombre.
function mappedValue(value: string, name: string, required: boolean): string {
  let result: string = value;
  while (true) {
    const at: number = result.indexOf("[$key$]", 0); if (at < 0) break;
    let start: number = at;
    if (start > 0 && result.charCodeAt(start - 1) == 62) {
      let depth: number = 0; start = start - 1;
      while (start >= 0) { const code: number = result.charCodeAt(start); if (code == 62) depth = depth + 1; else if (code == 60) { depth = depth - 1; if (depth == 0) break; } start = start - 1; }
    }
    while (start > 0 && (wordChar(result.charCodeAt(start - 1)) || result.charCodeAt(start - 1) == 46)) start = start - 1;
    result = result.slice(0, start) + (required && start == 0 && at + 7 == result.length ? "$fieldreq$" : "$fieldof$") + name + "$" + result.slice(start, at) + result.slice(at + 7, result.length);
  }
  return replaceWord(result, "$key$", "$lit:string=" + name);
}
