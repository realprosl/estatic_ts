// Bootstrap step 1. Standalone lexer: no parser, checker, AST or imports.
// Internal indices are UTF-8 bytes; public offsets/columns are UTF-16 units.

export class LexerToken {
  kind: string;
  lexeme: string;
  offset: number;
  line: number;
  column: number;
  endOffset: number;
  endLine: number;
  endColumn: number;
  constructor(kind: string, lexeme: string, offset: number, line: number, column: number,
              endOffset: number, endLine: number, endColumn: number) {
    this.kind = kind; this.lexeme = lexeme;
    this.offset = offset; this.line = line; this.column = column;
    this.endOffset = endOffset; this.endLine = endLine; this.endColumn = endColumn;
  }
}

export class LexerDiagnostic {
  message: string;
  offset: number;
  line: number;
  column: number;
  endOffset: number;
  endLine: number;
  endColumn: number;
  constructor(message: string, offset: number, line: number, column: number,
              endOffset: number, endLine: number, endColumn: number) {
    this.message = message; this.offset = offset; this.line = line; this.column = column;
    this.endOffset = endOffset; this.endLine = endLine; this.endColumn = endColumn;
  }
}

export class LexerResult {
  tokens: LexerToken[];
  diagnostics: LexerDiagnostic[];
  constructor(tokens: LexerToken[], diagnostics: LexerDiagnostic[]) {
    this.tokens = tokens; this.diagnostics = diagnostics;
  }
}

export class Lexer {
  source: string;
  byteOffset: number;
  offset: number;
  line: number;
  column: number;
  depth: number;
  tokens: LexerToken[];
  diagnostics: LexerDiagnostic[];
  expandedTemplates: boolean;
  constructor(source: string) {
    this.source = source; this.byteOffset = 0; this.offset = 0;
    this.line = 1; this.column = 1; this.depth = 0;
    this.tokens = []; this.diagnostics = [];
    this.expandedTemplates = false;
  }
  peek(ahead: number): string {
    if (this.byteOffset + ahead >= this.source.length) return "";
    return this.source.charAt(this.byteOffset + ahead);
  }
  atEnd(): boolean { return this.byteOffset >= this.source.length; }
  identifierStart(c: string): boolean {
    return c != "" && isIdentifierStartCode(utf8CodePoint(c, 0));
  }
  digit(c: string): boolean { return c != "" && "0123456789".includes(c, 0); }
  identifierPart(c: string): boolean { return c != "" && isIdentifierPartCode(utf8CodePoint(c, 0)); }
  atIdentifierStart(at: number): boolean { return at < this.source.length && isIdentifierStartCode(utf8CodePoint(this.source, at)); }
  atIdentifierPart(at: number): boolean { return at < this.source.length && isIdentifierPartCode(utf8CodePoint(this.source, at)); }
  keywordKind(word: string): string {
    if (word == "number" || word == "string" || word == "boolean" || word == "void" || word == "type") return "type";
    const words: string[] = ["let", "const", "function", "interface", "class", "new", "return", "if", "else",
      "while", "for", "break", "continue", "extends", "export", "true", "false", "async", "await", "using",
      "satisfies", "as", "enum", "switch", "case", "default", "of", "in", "delete", "instanceof", "typeof",
      "readonly", "union", "import", "private", "public", "protected", "static"];
    if (words.includes(word)) return word;
    return "identifier";
  }
  whitespace(): boolean {
    let code: number = this.source.charCodeAt(this.byteOffset);
    if (code >= 194 && code <= 223) {
      code = (code - 192) * 64 + this.source.charCodeAt(this.byteOffset + 1) - 128;
    } else if (code >= 224 && code <= 239) {
      code = (code - 224) * 4096 + (this.source.charCodeAt(this.byteOffset + 1) - 128) * 64
        + this.source.charCodeAt(this.byteOffset + 2) - 128;
    }
    return (code >= 9 && code <= 13) || code == 32 || code == 160 || code == 5760
      || (code >= 8192 && code <= 8202) || code == 8232 || code == 8233 || code == 8239
      || code == 8287 || code == 12288 || code == 65279;
  }
  advance(): string {
    if (this.byteOffset >= this.source.length) return "";
    const byte: number = this.source.charCodeAt(this.byteOffset);
    let width: number = 1;
    let units: number = 1;
    if (byte >= 240 && byte <= 244) { width = 4; units = 2; }
    else if (byte >= 224 && byte <= 239) width = 3;
    else if (byte >= 194 && byte <= 223) width = 2;
    const c: string = this.source.slice(this.byteOffset, this.byteOffset + width);
    this.byteOffset = this.byteOffset + width;
    this.offset = this.offset + units;
    if (c == "\n") { this.line = this.line + 1; this.column = 1; }
    else this.column = this.column + units;
    return c;
  }
  emit(kind: string, lexeme: string, offset: number, line: number, column: number): void {
    this.tokens.push(new LexerToken(kind, lexeme, offset, line, column, this.offset, this.line, this.column));
  }
  error(message: string, offset: number, line: number, column: number): void {
    this.diagnostics.push(new LexerDiagnostic(message, offset, line, column, this.offset, this.line, this.column));
  }
  trivia(): void {
    let newlines: number = 0;
    let scanning: boolean = true;
    while (scanning) {
      const c: string = this.peek(0);
      if (this.whitespace()) {
        if (c == "\n") newlines = newlines + 1;
        this.advance();
      } else if (c == "/" && this.peek(1) == "/") {
        while (!this.atEnd() && this.peek(0) != "\n") this.advance();
      } else if (c == "/" && this.peek(1) == "*") {
        const offset: number = this.offset; const line: number = this.line; const column: number = this.column;
        this.advance(); this.advance();
        while (!this.atEnd() && !(this.peek(0) == "*" && this.peek(1) == "/")) {
          if (this.peek(0) == "\n") newlines = newlines + 1;
          this.advance();
        }
        if (!this.atEnd()) { this.advance(); this.advance(); }
        else this.error("Comentario sin cerrar", offset, line, column);
      } else scanning = false;
    }
    // Like the host lexer, only parentheses/brackets suppress newlines.
    const next: string = this.peek(0);
    if (newlines > 0 && this.depth == 0 && (!(next != "" && ".([+-*/%=?:<>!&|^~".includes(next, 0)) || next+this.peek(1) == "++" || next+this.peek(1) == "--")) {
      this.emit("newline", "\n", this.offset, this.line, this.column);
    }
  }
  identifier(offset: number, line: number, column: number): void {
    const start: number = this.byteOffset;
    while (this.atIdentifierPart(this.byteOffset)) this.advance();
    const value: string = this.source.slice(start, this.byteOffset);
    this.emit(this.keywordKind(value), value, offset, line, column);
  }
  scanNumber(offset: number, line: number, column: number): void {
    const start: number = this.byteOffset;
    const prefix: string = this.peek(1);
    if (this.peek(0) == "0" && prefix != "" && "xXoObB".includes(prefix, 0)) {
      this.advance(); this.advance();
      let charset: string = "01_";
      if (prefix == "x" || prefix == "X") charset = "0123456789abcdefABCDEF_";
      else if (prefix == "o" || prefix == "O") charset = "01234567_";
      while (this.peek(0) != "" && charset.includes(this.peek(0), 0)) this.advance();
    } else {
      while (this.digit(this.peek(0)) || this.peek(0) == "_") this.advance();
      if (this.peek(0) == "." && this.digit(this.peek(1))) {
        this.advance();
        while (this.digit(this.peek(0)) || this.peek(0) == "_") this.advance();
      }
      // Exponente como en TS: 1e21, 2.5E-3, 1e+6.
      const marker: string = this.peek(0);
      if ((marker == "e" || marker == "E") && (this.digit(this.peek(1)) || ((this.peek(1) == "+" || this.peek(1) == "-") && this.digit(this.peek(2))))) {
        this.advance(); if (this.peek(0) == "+" || this.peek(0) == "-") this.advance();
        while (this.digit(this.peek(0)) || this.peek(0) == "_") this.advance();
      }
    }
    // #237: 123n es un literal bigint (solo enteros, sin punto ni exponente).
    if (this.peek(0) == "n" && this.source.slice(start, this.byteOffset).indexOf(".", 0) < 0 && !this.atIdentifierPart(this.byteOffset + 1)) {
      const text: string = this.source.slice(start, this.byteOffset); let exponent: boolean = false;
      if (!(text.startsWith("0x") || text.startsWith("0X"))) for (let at: number = 0; at < text.length; at = at + 1) if (text.charAt(at) == "e" || text.charAt(at) == "E") exponent = true;
      if (!exponent) this.advance();
    }
    this.emit("number", this.source.slice(start, this.byteOffset), offset, line, column);
  }
  // #RegExp: "/" abre un literal /patrón/flags donde no puede haber una división:
  // al principio o detrás de un operador, "(", ",", "=", "return"...
  regexAllowed(): boolean {
    if (this.tokens.length == 0) return true;
    const previous: string = this.tokens[this.tokens.length - 1].kind;
    return !["identifier","number","string","template-end",")","]","}","true","false","this","null","undefined","super","++","--"].includes(previous);
  }
  // Hay un "/" de cierre en la misma línea (fuera de una clase [...]).
  regexCloses(): boolean {
    let at: number = 1; let inClass: boolean = false;
    while (this.peek(at) != "" && this.peek(at) != "\n") {
      const c: string = this.peek(at);
      if (c == "\\") { at = at + 2; continue; }
      if (c == "[") inClass = true; else if (c == "]") inClass = false;
      else if (c == "/" && !inClass) return at > 1;
      at = at + 1;
    }
    return false;
  }
  scanRegex(offset: number, line: number, column: number): void {
    const start: number = this.byteOffset; this.advance(); let inClass: boolean = false;
    while (!this.atEnd() && this.peek(0) != "\n") {
      const c: string = this.peek(0);
      if (c == "\\") { this.advance(); if (!this.atEnd() && this.peek(0) != "\n") this.advance(); continue; }
      if (c == "[") inClass = true; else if (c == "]") inClass = false;
      else if (c == "/" && !inClass) break;
      this.advance();
    }
    if (this.peek(0) != "/") { this.error("Expresión regular sin cerrar", offset, line, column); return; }
    this.advance();
    while (this.atIdentifierPart(this.byteOffset)) this.advance();
    this.emit("regex", this.source.slice(start, this.byteOffset), offset, line, column);
  }
  scanString(offset: number, line: number, column: number): void {
    const quote: string = this.advance(); const begin: number = this.byteOffset;
    while (!this.atEnd() && this.peek(0) != quote && this.peek(0) != "\n") {
      if (this.peek(0) == "\\") { this.advance(); if (!this.atEnd()) this.advance(); }
      else this.advance();
    }
    if (this.peek(0) != quote) { this.error("Cadena sin cerrar", offset, line, column); return; }
    const value: string = decodeEscapes(this.source.slice(begin, this.byteOffset));
    this.advance(); this.emit("string", value, offset, line, column);
  }
  templateFailure(message: string, offset: number, line: number, column: number): void {
    while (!this.atEnd()) this.advance();
    this.error(message, offset, line, column);
  }
  templateString(): boolean {
    const quote: string = this.advance();
    while (!this.atEnd() && this.peek(0) != quote && this.peek(0) != "\n") {
      if (this.peek(0) == "\\") {
        this.advance(); if (this.peek(0) == "\n") return false;
      }
      if (!this.atEnd()) this.advance();
    }
    if (this.peek(0) != quote) return false;
    this.advance(); return true;
  }
  interpolation(byteStart: number, offset: number, line: number, column: number): void {
    let child: Lexer = new Lexer(this.source.slice(byteStart, this.byteOffset));
    child.expandedTemplates = true;
    const result: LexerResult = child.tokenize();
    for (const token of result.tokens) {
      if (token.kind != "eof") this.tokens.push(new LexerToken(token.kind, token.lexeme,
        offset + token.offset, line + token.line - 1, token.line == 1 ? column + token.column - 1 : token.column,
        offset + token.endOffset, line + token.endLine - 1, token.endLine == 1 ? column + token.endColumn - 1 : token.endColumn));
    }
    for (const diagnostic of result.diagnostics) this.diagnostics.push(new LexerDiagnostic(diagnostic.message,
      offset + diagnostic.offset, line + diagnostic.line - 1, diagnostic.line == 1 ? column + diagnostic.column - 1 : diagnostic.column,
      offset + diagnostic.endOffset, line + diagnostic.endLine - 1, diagnostic.endLine == 1 ? column + diagnostic.endColumn - 1 : diagnostic.endColumn));
  }
  scanTemplate(offset: number, line: number, column: number): void {
    this.advance(); const begin: number = this.byteOffset;
    if (this.expandedTemplates) this.emit("template-start", "`", offset, line, column);
    let partByte: number = this.byteOffset; let partOffset: number = this.offset;
    let partLine: number = this.line; let partColumn: number = this.column;
    let expressionByte: number = 0; let expressionOffset: number = 0;
    let expressionLine: number = 1; let expressionColumn: number = 1;
    // 0 = template text; positive values = interpolation brace depth.
    // An explicit stack avoids recursion and shields strings and comments.
    let frames: number[] = [0];
    while (!this.atEnd()) {
      const top: number = frames.length - 1; const depth: number = frames[top];
      const c: string = this.peek(0); const next: string = this.peek(1);
      if (depth == 0) {
        if (c == "\\") { this.advance(); if (!this.atEnd()) this.advance(); }
        else if (c == "`") {
          const end: number = this.byteOffset;
          const closeOffset: number = this.offset; const closeLine: number = this.line; const closeColumn: number = this.column;
          if (this.expandedTemplates && frames.length == 1) this.emit("template-text", this.source.slice(partByte, end), partOffset, partLine, partColumn);
          this.advance(); frames.pop();
          if (frames.length == 0) {
            if (this.expandedTemplates) this.emit("template-end", "`", closeOffset, closeLine, closeColumn);
            else this.emit("template", this.source.slice(begin, end), offset, line, column);
            return;
          }
        } else if (c == "$" && next == "{") {
          if (frames.length >= 128) { this.templateFailure("Límite de anidamiento de templates (128)", offset, line, column); return; }
          const openOffset: number = this.offset; const openLine: number = this.line; const openColumn: number = this.column;
          if (this.expandedTemplates && frames.length == 1) this.emit("template-text", this.source.slice(partByte, this.byteOffset), partOffset, partLine, partColumn);
          frames.push(1); this.advance(); this.advance();
          if (this.expandedTemplates && frames.length == 2) {
            this.emit("interpolation-start", "${", openOffset, openLine, openColumn);
            expressionByte = this.byteOffset; expressionOffset = this.offset; expressionLine = this.line; expressionColumn = this.column;
          }
        } else this.advance();
      } else if (c == "\"" || c == "'") {
        if (!this.templateString()) { this.templateFailure("Cadena sin cerrar en interpolación", offset, line, column); return; }
      } else if (c == "\\") { this.advance(); if (!this.atEnd()) this.advance(); // en una expresión regular: /\//
      } else if (c == "/" && next == "/") {
        while (!this.atEnd() && this.peek(0) != "\n") this.advance();
      } else if (c == "/" && next == "*") {
        this.advance(); this.advance();
        while (!this.atEnd() && !(this.peek(0) == "*" && this.peek(1) == "/")) this.advance();
        if (this.atEnd()) { this.templateFailure("Comentario sin cerrar en interpolación", offset, line, column); return; }
        this.advance(); this.advance();
      } else if (c == "`") {
        if (frames.length >= 128) { this.templateFailure("Límite de anidamiento de templates (128)", offset, line, column); return; }
        frames.push(0); this.advance();
      } else {
        if (c == "{") frames[top] = depth + 1;
        if (c == "}") {
          frames[top] = depth - 1;
          if (frames[top] == 0) {
            frames.pop();
            if (this.expandedTemplates && frames.length == 1) {
              this.interpolation(expressionByte, expressionOffset, expressionLine, expressionColumn);
              const closeOffset: number = this.offset; const closeLine: number = this.line; const closeColumn: number = this.column;
              this.advance(); this.emit("interpolation-end", "}", closeOffset, closeLine, closeColumn);
              partByte = this.byteOffset; partOffset = this.offset; partLine = this.line; partColumn = this.column;
              continue;
            }
          }
        }
        this.advance();
      }
    }
    this.error(frames[frames.length - 1] > 0 ? "Interpolación sin cerrar" : "Template sin cerrar", offset, line, column);
  }
  symbol(offset: number, line: number, column: number): void {
    const three: string = this.peek(0) + this.peek(1) + this.peek(2);
    if (three == "..." || three == "**=" || three == "<<=" || three == ">>=" || three == "??=" || three == "||=" || three == "&&=") {
      this.advance(); this.advance(); this.advance(); this.emit(three, three, offset, line, column); return;
    }
    // === y !== son == y != (el dialecto no convierte tipos al comparar).
    if (three == "===" || three == "!==") {
      const same: string = three == "===" ? "==" : "!=";
      this.advance(); this.advance(); this.advance(); this.emit(same, same, offset, line, column); return;
    }
    const two: string = this.peek(0) + this.peek(1);
    const doubles: string[] = ["++", "--", "==", "!=", "<=", ">=", "&&", "||", "=>", "??", "?.", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^="];
    if (doubles.includes(two)) {
      this.advance(); this.advance(); this.emit(two, two, offset, line, column); return;
    }
    const one: string = this.advance();
    if ("(){}[],;:.-+*/%=<>!?|&^~@".includes(one, 0)) {
      this.emit(one, one, offset, line, column);
      if (one == "(" || one == "[") this.depth = this.depth + 1;
      else if ((one == ")" || one == "]") && this.depth > 0) this.depth = this.depth - 1;
    } else this.error("Carácter inesperado '" + one + "'", offset, line, column);
  }
  tokenize(): LexerResult {
    // #!/usr/bin/env etsc en la primera línea.
    if (this.byteOffset == 0 && this.peek(0) == "#" && this.peek(1) == "!") while (!this.atEnd() && this.peek(0) != "\n") this.advance();
    while (!this.atEnd()) {
      this.trivia();
      if (!this.atEnd()) {
        const offset: number = this.offset; const line: number = this.line; const column: number = this.column;
        const c: string = this.peek(0);
        if (this.atIdentifierStart(this.byteOffset)) this.identifier(offset, line, column);
        // #nombre, privado de una clase: el parser le pone el nombre de la clase (privateNames).
        else if (c == "#" && this.atIdentifierStart(this.byteOffset + 1)) { this.advance(); const from: number = this.byteOffset; while (this.atIdentifierPart(this.byteOffset)) this.advance(); this.emit("identifier", "#" + this.source.slice(from, this.byteOffset), offset, line, column); }
        else if (this.digit(c)) this.scanNumber(offset, line, column);
        else if (c == "\"" || c == "'") this.scanString(offset, line, column);
        else if (c == "`") this.scanTemplate(offset, line, column);
        else if (c == "/" && this.peek(1) != "/" && this.peek(1) != "*" && this.regexAllowed() && this.regexCloses()) this.scanRegex(offset, line, column);
        else this.symbol(offset, line, column);
      }
    }
    this.emit("eof", "", this.offset, this.line, this.column);
    return new LexerResult(this.tokens, this.diagnostics);
  }
}

export function utf8Width(byte: number): number {
  if (byte >= 240 && byte <= 244) return 4;
  if (byte >= 224 && byte <= 239) return 3;
  if (byte >= 194 && byte <= 223) return 2;
  return 1;
}
export function utf8CodePoint(text: string, offset: number): number {
  if (offset < 0 || offset >= text.length) return -1;
  const b0: number = text.charCodeAt(offset);
  if (b0 < 128) return b0;
  if (b0 >= 194 && b0 <= 223 && offset + 1 < text.length) {
    return (b0 - 192) * 64 + (text.charCodeAt(offset + 1) - 128);
  }
  if (b0 >= 224 && b0 <= 239 && offset + 2 < text.length) {
    return (b0 - 224) * 4096 + (text.charCodeAt(offset + 1) - 128) * 64 + (text.charCodeAt(offset + 2) - 128);
  }
  if (b0 >= 240 && b0 <= 244 && offset + 3 < text.length) {
    return (b0 - 240) * 262144 + (text.charCodeAt(offset + 1) - 128) * 4096
      + (text.charCodeAt(offset + 2) - 128) * 64 + (text.charCodeAt(offset + 3) - 128);
  }
  return -1;
}
// #492: identificadores Unicode (ASCII + letras de los alfabetos habituales, sin símbolos ni emojis).
export function isIdentifierStartCode(code: number): boolean {
  if (code < 0) return false;
  if (code < 128) return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code == 95 || code == 36;
  if (code == 170 || code == 181 || code == 186) return true;
  if ((code >= 192 && code <= 214) || (code >= 216 && code <= 246) || (code >= 248 && code <= 705)) return true;
  if ((code >= 710 && code <= 721) || (code >= 736 && code <= 740) || code == 748 || code == 750) return true;
  if ((code >= 880 && code <= 884) || code == 886 || code == 887 || (code >= 891 && code <= 893) || code == 895 || code == 902 || (code >= 904 && code <= 906) || code == 908 || (code >= 910 && code <= 929) || (code >= 931 && code <= 1013) || (code >= 1015 && code <= 1153) || (code >= 1162 && code <= 1327)) return true;
  if ((code >= 1329 && code <= 1366) || (code >= 1376 && code <= 1416) || (code >= 1488 && code <= 1514) || (code >= 1519 && code <= 1522)) return true;
  if ((code >= 1568 && code <= 1610) || code == 1646 || code == 1647 || (code >= 1649 && code <= 1747) || code == 1749 || code == 1765 || code == 1766 || code == 1774 || code == 1775 || (code >= 1786 && code <= 1788) || code == 1791) return true;
  if ((code >= 2308 && code <= 2361) || code == 2365 || code == 2384 || (code >= 2392 && code <= 2401) || (code >= 2417 && code <= 2432)) return true;
  if ((code >= 7680 && code <= 7935) || (code >= 7936 && code <= 8124) || code == 8126 || (code >= 8130 && code <= 8140) || (code >= 8144 && code <= 8155) || (code >= 8160 && code <= 8172) || (code >= 8178 && code <= 8188)) return true;
  if ((code >= 12293 && code <= 12295) || (code >= 12353 && code <= 12438) || (code >= 12445 && code <= 12447) || (code >= 12449 && code <= 12538) || (code >= 12540 && code <= 12543)) return true;
  if ((code >= 13312 && code <= 19903) || (code >= 19968 && code <= 40959) || (code >= 44032 && code <= 55203) || (code >= 63744 && code <= 64255)) return true;
  return false;
}
export function isIdentifierPartCode(code: number): boolean {
  if (isIdentifierStartCode(code)) return true;
  if (code >= 48 && code <= 57) return true;
  if ((code >= 768 && code <= 879) || code == 8204 || code == 8205) return true;
  if ((code >= 1632 && code <= 1641) || (code >= 1776 && code <= 1785) || (code >= 2406 && code <= 2415)) return true;
  return false;
}

function hexValue(c: string): number {
  const code: number = c.length == 1 ? c.charCodeAt(0) : -1;
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 102) return code - 87;
  if (code >= 65 && code <= 70) return code - 55;
  return -1;
}
// Valor de `count` dígitos hexadecimales desde `at`, o -1 si alguno no lo es.
function hexRun(text: string, at: number, count: number): number {
  if (at + count > text.length) return -1;
  let value: number = 0;
  for (let k: number = 0; k < count; k = k + 1) { const digit: number = hexValue(text.charAt(at + k)); if (digit < 0) return -1; value = value * 16 + digit; }
  return value;
}
// Interpreta los escapes de un string o template como JavaScript: \n \t \r \b \f \v \0,
// \xHH, \uHHHH (con pares sustitutos), \u{...} y la continuación de línea. Un escape
// desconocido deja el carácter (\q es q). Los caracteres de control se construyen con
// String.fromCodePoint porque la semilla no entiende estos escapes en el propio código.
export function decodeEscapes(raw: string): string {
  let result: string = "";
  let at: number = 0;
  while (at < raw.length) {
    const c: string = raw.charAt(at);
    if (c != "\\" || at + 1 >= raw.length) { result = result + c; at = at + 1; continue; }
    const next: string = raw.charAt(at + 1); at = at + 2;
    if (next == "n") result = result + "\n";
    else if (next == "t") result = result + "\t";
    else if (next == "r") result = result + "\r";
    else if (next == "b") result = result + String.fromCodePoint(8);
    else if (next == "f") result = result + String.fromCodePoint(12);
    else if (next == "v") result = result + String.fromCodePoint(11);
    else if (next == "0" && (at >= raw.length || hexValue(raw.charAt(at)) < 0 || hexValue(raw.charAt(at)) > 9)) result = result + String.fromCodePoint(0);
    else if (next == "\n") { }
    else if (next == "\r") { if (raw.charAt(at) == "\n") at = at + 1; }
    else if (next == "x" && hexRun(raw, at, 2) >= 0) { result = result + String.fromCodePoint(hexRun(raw, at, 2)); at = at + 2; }
    else if (next == "u" && raw.charAt(at) == "{") {
      const close: number = raw.indexOf("}", at);
      let value: number = close > at + 1 ? 0 : -1;
      for (let k: number = at + 1; value >= 0 && k < close; k = k + 1) { const digit: number = hexValue(raw.charAt(k)); if (digit < 0 || value > 1114111) value = -1; else value = value * 16 + digit; }
      if (value >= 0 && value <= 1114111) { result = result + String.fromCodePoint(value); at = close + 1; }
      else result = result + next;
    } else if (next == "u" && hexRun(raw, at, 4) >= 0) {
      let value: number = hexRun(raw, at, 4); at = at + 4;
      // Un par sustituto \uD83D\uDE00 forma un solo carácter.
      if (value >= 55296 && value <= 56319 && raw.charAt(at) == "\\" && raw.charAt(at + 1) == "u") {
        const low: number = hexRun(raw, at + 2, 4);
        if (low >= 56320 && low <= 57343) { value = 65536 + (value - 55296) * 1024 + (low - 56320); at = at + 6; }
      }
      result = result + String.fromCodePoint(value);
    } else result = result + next;
  }
  return result;
}
export function tokenize(source: string): LexerResult {
  let lexer: Lexer = new Lexer(source);
  return lexer.tokenize();
}

// Alternative lexical representation; raw tokenize()/inspectTokens() stay stable.
// The lexer still owns delimiters, escapes and nested interpolation scanning.
export function tokenizeExpanded(source: string): LexerResult {
  let lexer: Lexer = new Lexer(source); lexer.expandedTemplates = true;
  return lexer.tokenize();
}

function jsonQuote(text: string): string {
  let result: string = "\"";
  const hex: string = "0123456789abcdef";
  for (let i: number = 0; i < text.length; i = i + 1) {
    const c: string = text.charAt(i);
    const code: number = text.charCodeAt(i);
    if (c == "\"") result = result + "\\\"";
    else if (c == "\\") result = result + "\\\\";
    else if (code < 32) result = result + "\\u00" + hex.charAt(Math.floor(code / 16)) + hex.charAt(code % 16);
    else result = result + c;
  }
  return result + "\"";
}
function jsonPosition(offset: number, line: number, column: number): string {
  return "{\"offset\":" + numberToString(offset) + ",\"line\":" + numberToString(line) + ",\"column\":" + numberToString(column) + "}";
}

// Test-facing function: JSON makes tokens and diagnostics inspectable without
// depending on a parser/checker or foreign C++ snippets in the bootstrap.
export function inspectTokens(source: string): string {
  const result: LexerResult = tokenize(source);
  // Las piezas se unen al final: `output = output + ...` copiaba el texto
  // acumulado en cada token (cuadrático: 140 KB de fuente tardaban más de un minuto).
  let tokens: string[] = [];
  for (const token of result.tokens) tokens.push("{\"kind\":" + jsonQuote(token.kind) + ",\"lexeme\":" + jsonQuote(token.lexeme)
      + ",\"span\":{\"start\":" + jsonPosition(token.offset, token.line, token.column)
      + ",\"end\":" + jsonPosition(token.endOffset, token.endLine, token.endColumn) + "}}");
  let diagnostics: string[] = [];
  for (const diagnostic of result.diagnostics) diagnostics.push("{\"phase\":\"lexer\",\"message\":" + jsonQuote(diagnostic.message)
      + ",\"span\":{\"start\":" + jsonPosition(diagnostic.offset, diagnostic.line, diagnostic.column)
      + ",\"end\":" + jsonPosition(diagnostic.endOffset, diagnostic.endLine, diagnostic.endColumn) + "}}");
  return "{\"tokens\":[" + tokens.join(",") + "],\"diagnostics\":[" + diagnostics.join(",") + "]}";
}
