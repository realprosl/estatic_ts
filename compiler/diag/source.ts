// A per-source bridge. No filesystem access, module resolution or shared state.
import { tokenizeExpanded, LexerToken, LexerDiagnostic, LexerResult } from "../lexer/index";
import { AttributeKind, AstNode, ParserToken, ParseResult, parseTokens, formatAst } from "../parser/index";

export class SourceDiagnostic {
  phase: string; code: string; severity: string; message: string; file: string; token: rc<ParserToken>; endToken: rc<ParserToken>;
  generatedId: string; generatedToken: rc<ParserToken>; generatedEndToken: rc<ParserToken>;
  constructor(phase: string, message: string, file: string, token: rc<ParserToken>) {
    this.phase = phase; this.code = phase.toUpperCase()+"_ERROR"; this.severity = "error"; this.message = message;
    const colon: number = message.indexOf(": ",0); let coded: boolean = colon > 0;
    for (let at: number = 0; at < colon; at = at+1) {
      const c: number = message.charCodeAt(at);
      if (!((c >= 65 && c <= 90) || (at > 0 && ((c >= 48 && c <= 57) || c == 95)))) coded = false;
    }
    if (coded) { this.code = message.slice(0,colon); this.message = message.slice(colon+2,message.length); }
    this.file = file; this.token = token; this.endToken = token; this.generatedId = ""; this.generatedToken = token; this.generatedEndToken = token;
  }
}
export function diagnosticAt(phase: string, message: string, file: string, node: constRef<AstNode>): SourceDiagnostic {
  let result = new SourceDiagnostic(phase,message,file,node.start); result.endToken = node.end;
  result.generatedId = node.generatedId; result.generatedToken = node.generatedStart; result.generatedEndToken = node.generatedEnd; return result;
}
export class SourceResult {
  file: string; tokens: rc<ParserToken>[]; ast: ParseResult;
  diagnostics: SourceDiagnostic[]; parsed: boolean; success: boolean;
  constructor(file: string, tokens: rc<ParserToken>[], ast: ParseResult, diagnostics: SourceDiagnostic[], parsed: boolean) {
    this.file = file; this.tokens = tokens; this.ast = ast; this.diagnostics = diagnostics;
    this.parsed = parsed; this.success = diagnostics.length == 0;
  }
}
function parserToken(token: LexerToken): rc<ParserToken> {
  return new ParserToken(token.kind, token.lexeme, token.offset, token.line, token.column,
    token.endOffset, token.endLine, token.endColumn);
}
function errorToken(diagnostic: LexerDiagnostic): rc<ParserToken> {
  return new ParserToken("error", "", diagnostic.offset, diagnostic.line, diagnostic.column,
    diagnostic.endOffset, diagnostic.endLine, diagnostic.endColumn);
}
export function parseSource(source: string, file: string = "<input>"): SourceResult {
  const lexical: LexerResult = tokenizeExpanded(source);
  let tokens: rc<ParserToken>[] = [];
  for (const token of lexical.tokens) tokens.push(parserToken(token));
  let diagnostics: SourceDiagnostic[] = [];
  for (const diagnostic of lexical.diagnostics) diagnostics.push(new SourceDiagnostic("lexer", diagnostic.message, file, errorToken(diagnostic)));
  const parsed: boolean = diagnostics.length == 0;
  let ast: ParseResult = new ParseResult(-1, [], []);
  if (parsed) {
    ast = parseTokens(tokens);
    // import.meta.url: file:// y la ruta de este fichero.
    for (let at: number = 0; at < ast.nodes.length; at = at + 1) if (ast.nodes[at].get(AttributeKind.Form) == "import.meta.url") for (let k: number = 0; k < ast.nodes[at].attributes.length; k = k + 1) if (ast.nodes[at].attributes[k].name == AttributeKind.Value) ast.nodes[at].attributes[k].value = "file://" + file;
    for (const diagnostic of ast.diagnostics) diagnostics.push(new SourceDiagnostic("parser", diagnostic.message, file, diagnostic.token));
  }
  return new SourceResult(file, tokens, ast, diagnostics, parsed);
}

// Observable demo output; callers can use parseSource without JSON serialization.
export function quoteSource(text: string): string {
  // Casi nunca hay nada que escapar (rutas, hashes, ids): entonces basta una
  // concatenación. Carácter a carácter costaba segundos al escribir el IR (#344).
  let plain: boolean = true;
  for (let i: number = 0; i < text.length; i = i + 1) { const code: number = text.charCodeAt(i); if (code == 34 || code == 92 || code < 32) { plain = false; break; } }
  if (plain) return "\"" + text + "\"";
  let parts: string[] = ["\""]; const hex: string = "0123456789abcdef"; let start: number = 0;
  for (let i: number = 0; i < text.length; i = i + 1) {
    const code: number = text.charCodeAt(i); if (code != 34 && code != 92 && code >= 32) continue;
    parts.push(text.slice(start, i)); start = i + 1;
    if (code == 34) parts.push("\\\""); else if (code == 92) parts.push("\\\\");
    else parts.push("\\u00" + hex.charAt(Math.floor(code / 16)) + hex.charAt(code % 16));
  }
  parts.push(text.slice(start, text.length)); parts.push("\""); return parts.join("");
}
function positionSource(offset: number, line: number, column: number): string {
  return "{\"offset\":" + numberToString(offset) + ",\"line\":" + numberToString(line) + ",\"column\":" + numberToString(column) + "}";
}
function spanSource(token: rc<ParserToken>): string {
  return "{\"start\":" + positionSource(token.offset, token.line, token.column)
    + ",\"end\":" + positionSource(token.endOffset, token.endLine, token.endColumn) + "}";
}
function diagnosticSpan(start: rc<ParserToken>, end: rc<ParserToken>): string {
  return "{\"start\":"+positionSource(start.offset,start.line,start.column)+",\"end\":"+positionSource(end.endOffset,end.endLine,end.endColumn)+"}";
}
// One public wire contract for every source/project diagnostic. Flat coordinates
// remain aliases for older consumers; renderers use span and generated.span.
export function formatDiagnostic(diagnostic: SourceDiagnostic): string {
  let generated: string = "null";
  if (diagnostic.generatedId != "") generated = "{\"sourceId\":"+quoteSource(diagnostic.generatedId)
    +",\"span\":"+diagnosticSpan(diagnostic.generatedToken,diagnostic.generatedEndToken)
    +",\"offset\":"+numberToString(diagnostic.generatedToken.offset)+",\"line\":"+numberToString(diagnostic.generatedToken.line)+",\"column\":"+numberToString(diagnostic.generatedToken.column)+"}";
  return "{\"schema\":\"ets-diagnostic-1\",\"file\":"+quoteSource(diagnostic.file)+",\"phase\":"+quoteSource(diagnostic.phase)
    +",\"code\":"+quoteSource(diagnostic.code)+",\"severity\":"+quoteSource(diagnostic.severity)+",\"message\":"+quoteSource(diagnostic.message)
    +",\"span\":"+diagnosticSpan(diagnostic.token,diagnostic.endToken)+",\"generated\":"+generated
    +",\"offset\":"+numberToString(diagnostic.token.offset)+",\"line\":"+numberToString(diagnostic.token.line)+",\"column\":"+numberToString(diagnostic.token.column)+"}";
}
export function formatSource(result: SourceResult): string {
  let output: string[] = ["{\"file\":" + quoteSource(result.file) + ",\"parsed\":" + (result.parsed ? "true" : "false")
    + ",\"success\":" + (result.success ? "true" : "false") + ",\"tokens\":["];
  let separator: string = "";
  for (const token of result.tokens) {
    output.push(separator + "{\"kind\":" + quoteSource(token.kind) + ",\"lexeme\":" + quoteSource(token.lexeme) + ",\"span\":" + spanSource(token) + "}");
    separator = ",";
  }
  output.push("],\"ast\":" + formatAst(result.ast) + ",\"diagnostics\":["); separator = "";
  for (const diagnostic of result.diagnostics) {
    output.push(separator + formatDiagnostic(diagnostic));
    separator = ",";
  }
  output.push("]}"); return output.join("");
}
export function inspectSource(source: string, file: string = "<input>"): string {
  const result: SourceResult = parseSource(source, file);
  return formatSource(result);
}
