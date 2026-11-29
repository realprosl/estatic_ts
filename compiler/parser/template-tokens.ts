// Lexical adapter for the isolated parser. No AST construction.
// Tokens come from the native ETS lexer (compiler/lexer/demo.ts), built with
// the seed: stage 0 is no longer involved (#140).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export type Position = { offset: number; line: number; column: number };
export type ParserInputToken = { kind: string; lexeme: string; span: { start: Position; end: Position } };
export type LexDiagnostic = { message: string; span: { start: Position; end: Position } };

// Lexical errors: the native lexer reports them instead of throwing.
export class LexError extends Error {
  diagnostics: LexDiagnostic[];
  constructor(diagnostics: LexDiagnostic[]) { super(diagnostics.map(d => d.message).join("\n")); this.diagnostics = diagnostics; }
}

let lexerBinary = "";
// Binario del demo del lexer (buildLoader("compiler/lexer/demo.ts")).
export function useLexer(binary: string): void { lexerBinary = binary; }
// Tokens of the native lexer; throws LexError if it reports diagnostics.
export function lex(source: string): ParserInputToken[] {
  if (lexerBinary === "") throw new Error("useLexer(binario) antes de lex()");
  // Una fuente grande no cabe en argv: va por un fichero temporal.
  let args = [source], file = "";
  if (source.length > 64 * 1024) { file = join(mkdtempSync(join(tmpdir(), "estatic-lex-")), "source.ts"); writeFileSync(file, source); args = ["--file", file]; }
  let output: string;
  try { output = execFileSync(lexerBinary, args, { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 }); }
  finally { if (file !== "") rmSync(dirname(file), { recursive: true, force: true }); }
  const result = JSON.parse(output) as { tokens: ParserInputToken[]; diagnostics: LexDiagnostic[] };
  if (result.diagnostics.length > 0) throw new LexError(result.diagnostics);
  return result.tokens;
}

type TemplateRange = { start: number; end: number };
type TemplateScan = { end: number; parts: TemplateRange[]; expressions: TemplateRange[]; error?: string };

// A zero frame is template text; a positive frame is an interpolation's
// brace depth. Strings and comments shield punctuation. No recursive calls.
// Offsets index UTF-16 code units, like the lexer and source spans.
function scanTemplate(source: string, start = 0): TemplateScan {
  const frames = [0], parts: TemplateRange[] = [], expressions: TemplateRange[] = [];
  let cursor = start + 1, part = cursor, expression = cursor;
  const fail = (error: string): TemplateScan => ({ end: source.length, parts, expressions, error });
  const push = (depth: number): boolean => {
    if (frames.length >= 128) return false;
    frames.push(depth); return true;
  };
  while (cursor < source.length) {
    const top = frames.length - 1, depth = frames[top];
    const c = source[cursor], next = source[cursor + 1];
    if (depth === 0) {
      if (c === "\\") { cursor = Math.min(cursor + 2, source.length); continue; }
      if (c === "`") {
        frames.pop(); cursor++;
        if (!frames.length) { parts.push({ start: part, end: cursor - 1 }); return { end: cursor, parts, expressions }; }
      } else if (c === "$" && next === "{") {
        if (frames.length === 1) { parts.push({ start: part, end: cursor }); expression = cursor + 2; }
        if (!push(1)) return fail("Límite de anidamiento de templates (128)");
        cursor += 2;
      } else cursor++;
    } else if (c === "'" || c === '"') {
      const quote = c; cursor++;
      while (cursor < source.length && source[cursor] !== quote && source[cursor] !== "\n") {
        if (source[cursor] === "\\") {
          cursor++; if (source[cursor] === "\n") break;
        }
        if (cursor < source.length) cursor++;
      }
      if (source[cursor] !== quote) return fail("Cadena sin cerrar en interpolación");
      cursor++;
    } else if (c === "/" && next === "/") {
      cursor += 2; while (cursor < source.length && source[cursor] !== "\n") cursor++;
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", cursor + 2);
      if (end < 0) return fail("Comentario sin cerrar en interpolación");
      cursor = end + 2;
    } else if (c === "`") {
      if (!push(0)) return fail("Límite de anidamiento de templates (128)");
      cursor++;
    } else {
      if (c === "{") frames[top]++;
      if (c === "}") {
        frames[top]--;
        if (frames[top] === 0) {
          frames.pop();
          if (frames.length === 1) { expressions.push({ start: expression, end: cursor }); part = cursor + 1; }
        }
      }
      cursor++;
    }
  }
  return fail(frames.at(-1)! > 0 ? "Interpolación sin cerrar" : "Template sin cerrar");
}

// Index every original code unit, including both halves of astral characters.
function templatePositions(source: string, start: Position): Position[] {
  const positions = [{ ...start }]; let position = start;
  for (let i = 0; i < source.length; i++) {
    position = { offset: position.offset + 1, line: position.line + (source[i] === "\n" ? 1 : 0), column: source[i] === "\n" ? 1 : position.column + 1 };
    positions.push(position);
  }
  return positions;
}

export function prepareParserTokens(tokens: readonly ParserInputToken[], nesting = 0): ParserInputToken[] {
  return tokens.flatMap(token => {
    if (token.kind !== "template") return [token];
    if (nesting >= 128) return [{ ...token, kind: "template-error", lexeme: "Límite de anidamiento de templates (128)" }];
    const text = "`" + token.lexeme + "`", scan = scanTemplate(text);
    if (scan.error || scan.end !== text.length) return [{ ...token, kind: "template-error", lexeme: scan.error ?? "Token template crudo inválido" }];
    const positions = templatePositions(text, token.span.start);
    const make = (kind: string, lexeme: string, start: number, end: number): ParserInputToken =>
      ({ kind, lexeme, span: { start: positions[start], end: positions[end] } });
    const output: ParserInputToken[] = [make("template-start", "`", 0, 1)];
    for (let index = 0; index < scan.parts.length; index++) {
      const part = scan.parts[index]; output.push(make("template-text", text.slice(part.start, part.end), part.start, part.end));
      const expression = scan.expressions[index]; if (!expression) continue;
      output.push(make("interpolation-start", "${", expression.start - 2, expression.start));
      const base = positions[expression.start];
      const rebase = (p: Position): Position => ({ offset: base.offset + p.offset, line: base.line + p.line - 1, column: p.line === 1 ? base.column + p.column - 1 : p.column });
      let inner: ParserInputToken[];
      try { inner = lex(text.slice(expression.start, expression.end)); }
      catch (error) {
        if (!(error instanceof LexError)) throw error;
        throw new LexError(error.diagnostics.map(d => ({ ...d, span: { ...d.span, start: rebase(d.span.start), end: rebase(d.span.end) } })));
      }
      const relocated = inner.filter(item => item.kind !== "eof").map(item =>
        ({ ...item, span: { ...item.span, start: rebase(item.span.start), end: rebase(item.span.end) } }));
      for (const item of prepareParserTokens(relocated, nesting + 1)) output.push(item);
      output.push(make("interpolation-end", "}", expression.end, expression.end + 1));
    }
    output.push(make("template-end", "`", text.length - 1, text.length));
    return output;
  });
}
