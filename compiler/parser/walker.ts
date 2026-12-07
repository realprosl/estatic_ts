// Recorrido del AST con ganchos (#157), sin más dependencias que el parser.
//
// astSteps() recorre el AST una vez y walkSteps() entrega los pasos a un oyente
// (AstListener): enter() al entrar en un nodo (si devuelve false no se baja a sus
// hijos) y leave() al salir. Separar los dos pasos deja el AST sin préstamos
// mientras corre el código del oyente, y varios oyentes comparten un recorrido.
// El recorrido es en preorden y en el orden de las aristas (el de la fuente). El
// parser recupera errores, así que también se recorren ficheros a medio escribir.
import { ParseResult, AstNode } from "./parser";
import { EdgeRole, NodeKind, edgeRoleName, AttributeKind } from "../ast/index";

// Lo que el oyente ve de cada nodo: el recorrido ya resolvió su clase, su nombre
// y su rango LSP, así que el oyente no necesita el AST (ni tomarlo prestado).
export class AstVisit {
  node: number; parent: number; role: string; depth: number; kind: NodeKind; name: string; range: LspRange;
  constructor(node: number, parent: number, role: string, depth: number, kind: NodeKind, name: string, range: LspRange) { this.node = node; this.parent = parent; this.role = role; this.depth = depth; this.kind = kind; this.name = name; this.range = range; }
  clone(): AstVisit { return new AstVisit(this.node, this.parent, this.role, this.depth, this.kind, this.name, new LspRange(new LspPosition(this.range.start.line, this.range.start.character), new LspPosition(this.range.end.line, this.range.end.character))); }
}
export interface AstListener {
  // Al entrar en el nodo; si devuelve false no se baja a sus hijos.
  enter(visit: AstVisit): boolean;
  // Al salir del nodo, después de todos sus hijos.
  leave(visit: AstVisit): void;
}

class WalkFrame {
  visit: AstVisit; next: number;
  constructor(visit: AstVisit) { this.visit = visit; this.next = 0; }
}
function visitOf(ast: constRef<ParseResult>, node: number, parent: number, role: string, depth: number): AstVisit {
  return new AstVisit(node, parent, role, depth, ast.nodes[node].kind, nodeName(ast, node), nodeRange(ast, node));
}
// Un paso del recorrido: entrar (entering) o salir de un nodo.
export class AstStep {
  entering: boolean; visit: AstVisit;
  constructor(entering: boolean, visit: AstVisit) { this.entering = entering; this.visit = visit; }
}

// Los pasos del recorrido completo en preorden, con una pila explícita para que
// un fichero grande no desborde la pila de C++.
export function astSteps(ast: constRef<ParseResult>): AstStep[] {
  let steps: AstStep[] = [];
  if (ast.root < 0 || ast.root >= ast.nodes.length) return steps;
  let stack: WalkFrame[] = [new WalkFrame(visitOf(ast, ast.root, -1, "", 0))];
  steps.push(new AstStep(true, stack[0].visit));
  while (stack.length > 0) {
    const top: number = stack.length - 1; const node: number = stack[top].visit.node;
    if (stack[top].next < ast.nodes[node].edges.length) {
      const at: number = stack[top].next; stack[top].next = at + 1;
      const child: number = ast.nodes[node].edges[at].node; const role: EdgeRole = ast.nodes[node].edges[at].role;
      if (child >= 0 && child < ast.nodes.length) { const visit: AstVisit = visitOf(ast, child, node, edgeRoleName(role), stack[top].visit.depth + 1); stack.push(new WalkFrame(visit)); steps.push(new AstStep(true, visit)); }
      continue;
    }
    steps.push(new AstStep(false, stack[top].visit)); stack.pop();
  }
  return steps;
}

// Lleva los pasos al oyente, que entra por valor y se devuelve con su estado; si enter() devuelve false, se salta el subárbol
// (y su leave(), que sí se entrega para que la pila del oyente cuadre).
export function walkSteps<L extends AstListener>(steps: AstStep[], start: L): L {
  let listener: L = start; let skipping: number = -1;
  for (let k: number = 0; k < steps.length; k = k + 1) {
    const entering: boolean = steps[k].entering; const node: number = steps[k].visit.node;
    if (skipping >= 0) { if (!entering && node == skipping) { skipping = -1; listener.leave(steps[k].visit.clone()); } continue; }
    if (entering) { if (!listener.enter(steps[k].visit.clone())) skipping = node; }
    else listener.leave(steps[k].visit.clone());
  }
  return listener;
}

// Posición y rango en el formato de LSP: líneas y caracteres desde 0, en UTF-16.
export class LspPosition {
  line: number; character: number;
  constructor(line: number, character: number) { this.line = line; this.character = character; }
  json(): string { return "{\"line\":" + numberToString(this.line) + ",\"character\":" + numberToString(this.character) + "}"; }
}
export class LspRange {
  start: LspPosition; end: LspPosition;
  constructor(start: LspPosition, end: LspPosition) { this.start = start; this.end = end; }
  json(): string { return "{\"start\":" + this.start.json() + ",\"end\":" + this.end.json() + "}"; }
}
export function nodeRange(ast: constRef<ParseResult>, node: number): LspRange {
  const n: rc<AstNode> = ast.nodes[node];
  return new LspRange(new LspPosition(n.start.line - 1, n.start.column - 1), new LspPosition(n.end.endLine - 1, n.end.endColumn - 1));
}
// El nombre del nodo: el de su declaración, su clave o la función a la que llama.
export function nodeName(ast: constRef<ParseResult>, node: number): string {
  const n: rc<AstNode> = ast.nodes[node];
  for (const kind of [AttributeKind.Name, AttributeKind.Key, AttributeKind.Callee, AttributeKind.Method, AttributeKind.Member, AttributeKind.ClassName]) { const value: string = n.get(kind); if (value != "") return value; }
  return "";
}
export function childrenWithRole(ast: constRef<ParseResult>, node: number, role: EdgeRole): number[] {
  let children: number[] = [];
  for (const edge of ast.nodes[node].edges) if (edge.role == role) children.push(edge.node);
  return children;
}
