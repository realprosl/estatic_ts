// textDocument/documentSymbol (#157): el esquema del fichero solo con el parser.
import { NodeKind } from "../../ast/index";
import { AstVisit } from "../walker";

// SymbolKind de LSP de cada declaración (0 = no es un símbolo del esquema).
function symbolKind(kind: NodeKind): number {
  if (kind == NodeKind.ClassDeclaration) return 5;
  if (kind == NodeKind.ClassMethod || kind == NodeKind.InterfaceMethod) return 6;
  if (kind == NodeKind.ClassField || kind == NodeKind.InterfaceField) return 8;
  if (kind == NodeKind.EnumDeclaration) return 10;
  if (kind == NodeKind.InterfaceDeclaration) return 11;
  if (kind == NodeKind.FunctionDeclaration) return 12;
  if (kind == NodeKind.VariableDeclaration) return 13;
  if (kind == NodeKind.EnumMember) return 22;
  if (kind == NodeKind.TypeAliasDeclaration || kind == NodeKind.UnionDeclaration) return 26;
  return 0;
}
function quoted(text: string): string {
  let out: string = "\"";
  for (let k: number = 0; k < text.length; k = k + 1) { const c: string = text.charAt(k); if (c == "\"" || c == "\\") out = out + "\\" + c; else out = out + c; }
  return out + "\"";
}

export class DocumentSymbols {
  // Pila de los símbolos abiertos: el texto JSON de sus hijos y si el nodo abrió un símbolo.
  children: string[]; opened: number[]; heads: string[]; depth: number;
  constructor() { this.children = [""]; this.opened = []; this.heads = []; this.depth = 0; }
  enter(visit: AstVisit): boolean {
    const kind: number = symbolKind(visit.kind); const name: string = visit.name;
    // Las variables solo en el nivel superior; los nodos sintéticos (__Lit…) no son del usuario.
    const shown: boolean = kind != 0 && name != "" && !name.startsWith("__") && !(visit.kind == NodeKind.VariableDeclaration && this.depth > 0);
    this.opened.push(shown ? 1 : 0);
    if (shown) {
      const range: string = visit.range.json();
      this.heads.push("{\"name\":" + quoted(name) + ",\"kind\":" + numberToString(kind) + ",\"range\":" + range + ",\"selectionRange\":" + range + ",\"children\":[");
      this.children.push(""); this.depth = this.depth + 1;
    }
    return true;
  }
  leave(visit: AstVisit): void {
    const shown: boolean = this.opened[this.opened.length - 1] == 1; this.opened.pop();
    if (!shown) return;
    const symbol: string = this.heads[this.heads.length - 1] + this.children[this.children.length - 1] + "]}";
    this.heads.pop(); this.children.pop(); this.depth = this.depth - 1;
    const at: number = this.children.length - 1; this.children[at] = this.children[at] == "" ? symbol : this.children[at] + "," + symbol;
  }
  json(): string { return "[" + this.children[0] + "]"; }
}
