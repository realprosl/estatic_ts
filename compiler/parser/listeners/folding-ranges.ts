// textDocument/foldingRange (#157): bloques, clases, interfaces y literales de varias líneas.
import { NodeKind } from "../../ast/index";
import { AstVisit } from "../walker";

export class FoldingRanges {
  ranges: string[];
  constructor() { this.ranges = []; }
  enter(visit: AstVisit): boolean {
    const kind: NodeKind = visit.kind;
    if ([NodeKind.BlockStatement, NodeKind.ClassDeclaration, NodeKind.InterfaceDeclaration, NodeKind.ObjectLiteralExpression, NodeKind.ArrayLiteralExpression, NodeKind.EnumDeclaration, NodeKind.UnionDeclaration].includes(kind)) {
      const range = visit.range;
      if (range.end.line > range.start.line) this.ranges.push("{\"startLine\":" + numberToString(range.start.line) + ",\"endLine\":" + numberToString(range.end.line) + "}");
    }
    return true;
  }
  leave(visit: AstVisit): void {}
  json(): string { return "[" + this.ranges.join(",") + "]"; }
}
