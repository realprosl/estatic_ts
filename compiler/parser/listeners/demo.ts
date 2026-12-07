// Demo de los oyentes (#157): imprime el esquema y los plegados de un fichero en JSON de LSP.
import { parseSource } from "../../diag/index";
import { astSteps, walkSteps, AstVisit } from "../walker";
import { DocumentSymbols } from "./document-symbols";
import { FoldingRanges } from "./folding-ranges";
import { NodeKind, nodeKindName } from "../../ast/index";

// Traza de entradas y salidas; no baja a las clases (enter() == false).
class Trace {
  steps: string[];
  constructor() { this.steps = []; }
  enter(visit: AstVisit): boolean { this.steps.push("+" + nodeKindName(visit.kind)); return visit.kind != NodeKind.ClassDeclaration; }
  leave(visit: AstVisit): void { this.steps.push("-" + nodeKindName(visit.kind)); }
  json(): string { let out: string = "["; for (let k: number = 0; k < this.steps.length; k = k + 1) out = out + (k > 0 ? "," : "") + "\"" + this.steps[k] + "\""; return out + "]"; }
}
import { argument, argumentCount } from "estatic:process/args";
import { readText } from "../../platform/index";

const source: string = argumentCount() > 1 ? readText(argument(1)) : "function f(): void {\n}\n";
const parsed = parseSource(source, argumentCount() > 1 ? argument(1) : "<demo>");
const steps = astSteps(parsed.ast);
const symbols: DocumentSymbols = walkSteps(steps, new DocumentSymbols());
const folding: FoldingRanges = walkSteps(steps, new FoldingRanges());
const trace: Trace = walkSteps(steps, new Trace());
print("{\"symbols\":" + symbols.json() + ",\"folding\":" + folding.json() + ",\"trace\":" + trace.json() + ",\"diagnostics\":" + numberToString(parsed.diagnostics.length) + "}");
