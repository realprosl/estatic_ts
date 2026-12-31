// etsc fmt: formatear fuentes ETS.
//
// Solo cambia espacios: sangría (2 por nivel), separación entre tokens donde no
// hay duda, espacios al final de línea, líneas en blanco repetidas y el salto
// final. No une ni parte líneas, así que el código significa lo mismo (un salto
// de línea puede separar sentencias). Los comentarios, las cadenas y las
// plantillas se conservan. El resultado se compara token a token con el original
// antes de escribirlo.
import { tokenizeExpanded, LexerToken } from "../lexer/index";
import { parseSource } from "../diag/index";
import { exists, files, hostError, readText, stdinText, writeText } from "../platform/index";
import { renderDiagnostic, setDiagnosticSource } from "./diagnostics";
import { exitProcess } from "estatic:process/args";

// Trozos de la fuente. "text" es lo que no se toca por dentro: cadenas,
// plantillas, expresiones regulares y comentarios de bloque.
class Piece {
  kind: string; // word, number, punct, text, comment, block
  text: string;
  line: number; // línea en la que empieza (desde 0)
  endLine: number;
  spaced: boolean; // había espacio antes
  constructor(kind: string, text: string, line: number, endLine: number, spaced: boolean) {
    this.kind = kind; this.text = text; this.line = line; this.endLine = endLine; this.spaced = spaced;
  }
}

function wordCharacter(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code == 95 || code == 36 || code >= 128;
}
// Tras estos tokens, una `/` abre una expresión regular.
function regexAllowed(previous: string, kind: string): boolean {
  if (kind == "") return true;
  if (kind == "word") return ["return", "case", "typeof", "in", "of", "await", "yield", "delete"].includes(previous);
  return kind == "punct" && previous != ")" && previous != "]" && previous != "}";
}

const operators: string[] = [">>>=", "...", "===", "!==", "**=", "<<=", ">>=", "&&=", "||=", "??=", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "**"];

class Scanner {
  source: string; at: number; line: number; pieces: Piece[]; ok: boolean;
  constructor(source: string) { this.source = source; this.at = 0; this.line = 0; this.pieces = []; this.ok = true; }
  code(ahead: number): number { return this.at + ahead < this.source.length ? this.source.charCodeAt(this.at + ahead) : -1; }
  // Avanza hasta `end` contando líneas y devuelve el texto recorrido.
  take(end: number): string {
    const text: string = this.source.slice(this.at, end);
    for (let k: number = this.at; k < end; k = k + 1) if (this.source.charCodeAt(k) == 10) this.line = this.line + 1;
    this.at = end;
    return text;
  }
  // Fin de una cadena que empieza en `from` (la comilla está en `from`).
  quoted(from: number): number {
    const quote: number = this.source.charCodeAt(from);
    let k: number = from + 1;
    while (k < this.source.length) {
      const c: number = this.source.charCodeAt(k);
      if (c == 92) k = k + 2;
      else if (c == quote) return k + 1;
      else k = k + 1;
    }
    this.ok = false;
    return this.source.length;
  }
  // Fin de una plantilla, con sus ${…} anidados.
  template(from: number): number {
    let k: number = from + 1;
    while (k < this.source.length) {
      const c: number = this.source.charCodeAt(k);
      if (c == 92) k = k + 2;
      else if (c == 96) return k + 1;
      else if (c == 36 && k + 1 < this.source.length && this.source.charCodeAt(k + 1) == 123) k = this.interpolation(k + 2);
      else k = k + 1;
    }
    this.ok = false;
    return this.source.length;
  }
  interpolation(from: number): number {
    let depth: number = 1; let k: number = from; let prev: string = "{"; let prevKind: string = "punct";
    while (k < this.source.length) {
      const c: number = this.source.charCodeAt(k);
      if (c == 32 || c == 9 || c == 10 || c == 13 || c == 11 || c == 12) { k = k + 1; continue; }
      if (c == 34 || c == 39) { k = this.quoted(k); prev = ""; prevKind = "text"; }
      else if (c == 96) { k = this.template(k); prev = ""; prevKind = "text"; }
      else if (c == 47 && k + 1 < this.source.length && this.source.charCodeAt(k + 1) == 47) { const end: number = this.source.indexOf("\n", k + 2); k = end < 0 ? this.source.length : end + 1; }
      else if (c == 47 && k + 1 < this.source.length && this.source.charCodeAt(k + 1) == 42) { const end: number = this.source.indexOf("*/", k + 2); k = end < 0 ? this.source.length : end + 2; }
      else if (c == 47 && regexAllowed(prev, prevKind)) {
        const reEnd: number = this.regex(k);
        if (reEnd > 0) { k = reEnd; prev = ""; prevKind = "text"; }
        else { prev = "/"; prevKind = "punct"; k = k + 1; }
      } else if (wordCharacter(c)) {
        let end: number = k + 1;
        while (end < this.source.length && wordCharacter(this.source.charCodeAt(end))) end = end + 1;
        prev = this.source.slice(k, end);
        prevKind = c >= 48 && c <= 57 ? "number" : "word";
        k = end;
      } else {
        if (c == 123) depth = depth + 1;
        if (c == 125) { depth = depth - 1; if (depth == 0) return k + 1; }
        prev = this.source.slice(k, k + 1);
        prevKind = "punct";
        k = k + 1;
      }
    }
    this.ok = false;
    return this.source.length;
  }
  // Fin de una expresión regular que empieza en `from`, o -1 si no lo es.
  regex(from: number): number {
    let k: number = from + 1; let inClass: boolean = false;
    while (k < this.source.length) {
      const c: number = this.source.charCodeAt(k);
      if (c == 10) return -1;
      if (c == 92) k = k + 2;
      else {
        if (c == 91) inClass = true;
        if (c == 93) inClass = false;
        k = k + 1;
        if (c == 47 && !inClass) {
          while (k < this.source.length && wordCharacter(this.source.charCodeAt(k))) k = k + 1;
          return k;
        }
      }
    }
    return -1;
  }
  push(kind: string, end: number, spaced: boolean): void {
    const line: number = this.line;
    const text: string = this.take(end);
    this.pieces.push(new Piece(kind, text, line, this.line, spaced));
  }
  scan(): void {
    let spaced: boolean = false; let previous: string = ""; let previousKind: string = "";
    while (this.at < this.source.length) {
      const c: number = this.code(0); const next: number = this.code(1);
      if (c == 32 || c == 9 || c == 10 || c == 13 || c == 11 || c == 12) { this.take(this.at + 1); spaced = true; continue; }
      let comment: boolean = false;
      if (c == 47 && next == 47) {
        let end: number = this.source.indexOf("\n", this.at); if (end < 0) end = this.source.length;
        this.push("comment", end, spaced); comment = true;
      } else if (c == 47 && next == 42) {
        const close: number = this.source.indexOf("*/", this.at + 2);
        if (close < 0) this.ok = false;
        this.push("block", close < 0 ? this.source.length : close + 2, spaced); comment = true;
      } else if (c == 34 || c == 39) this.push("text", this.quoted(this.at), spaced);
      else if (c == 96) this.push("text", this.template(this.at), spaced);
      else if (c >= 48 && c <= 57) {
        let end: number = this.at + 1;
        while (end < this.source.length) {
          const d: number = this.source.charCodeAt(end); const before: number = this.source.charCodeAt(end - 1);
          if (wordCharacter(d) || d == 46 || ((d == 43 || d == 45) && (before == 101 || before == 69) && this.source.charCodeAt(this.at + 1) != 120 && this.source.charCodeAt(this.at + 1) != 88)) end = end + 1;
          else break;
        }
        this.push("number", end, spaced);
      } else if (wordCharacter(c)) {
        let end: number = this.at + 1;
        while (end < this.source.length && wordCharacter(this.source.charCodeAt(end))) end = end + 1;
        this.push("word", end, spaced);
      } else {
        const regexEnd: number = c == 47 && regexAllowed(previous, previousKind) ? this.regex(this.at) : -1;
        if (regexEnd > 0) this.push("text", regexEnd, spaced);
        else {
          let width: number = 1;
          for (const operator of operators) if (operator.length > width && this.source.slice(this.at, this.at + operator.length) == operator) width = operator.length;
          this.push("punct", this.at + width, spaced);
        }
      }
      if (!comment) { previous = this.pieces[this.pieces.length - 1].text; previousKind = this.pieces[this.pieces.length - 1].kind; }
      spaced = false;
    }
  }
}

function opens(piece: constRef<Piece>): boolean { return piece.kind == "punct" && (piece.text == "{" || piece.text == "(" || piece.text == "["); }
function closes(piece: constRef<Piece>): boolean { return piece.kind == "punct" && (piece.text == "}" || piece.text == ")" || piece.text == "]"); }
// Operadores binarios sin otra lectura posible: siempre con espacios alrededor.
// Fuera quedan los que también son tipos o prefijos (< > * & ^ ~ ? | - + !).
function spacedOperator(text: string): boolean {
  return ["=", "=>", "==", "!=", "===", "!==", "<=", "&&", "||", "??", "+=", "-=", "*=", "/=", "%=", "|=", "^=", "**=", "&&=", "||=", "??="].includes(text);
}
function spacedKeyword(text: string): boolean {
  return ["if", "for", "while", "switch", "return", "case", "else", "do", "of", "in", "as", "satisfies", "instanceof", "await", "const", "let", "import", "export", "from"].includes(text);
}

// Distingue el `?` y el `:` de una condición de los de los tipos (`x?: T`, `T?`):
// tras el de un tipo no puede empezar una expresión.
function markTernaries(pieces: ref<Piece[]>): void {
  // Condiciones abiertas en cada nivel de paréntesis, corchetes y llaves.
  let pending: number[] = [0];
  for (let k: number = 0; k < pieces.length; k = k + 1) {
    if (pieces[k].kind != "punct") continue;
    const text: string = pieces[k].text;
    if (text == "(" || text == "[" || text == "{") pending.push(0);
    else if (text == ")" || text == "]" || text == "}") { if (pending.length > 1) pending.pop(); }
    else if (text == ";") pending[pending.length - 1] = 0;
    else if (text == "?") {
      let next: number = k + 1;
      while (next < pieces.length && (pieces[next].kind == "comment" || pieces[next].kind == "block")) next = next + 1;
      if (next >= pieces.length) continue;
      const starts: boolean = ["word", "number", "text"].includes(pieces[next].kind) || ["(", "-", "!", "~", "++", "--"].includes(pieces[next].text);
      if (!starts || ["as", "satisfies", "extends", "in", "of", "instanceof"].includes(pieces[next].text)) continue;
      pieces[k].kind = "ternary"; pending[pending.length - 1] = pending[pending.length - 1] + 1;
    } else if (text == ":" && pending[pending.length - 1] > 0) {
      pieces[k].kind = "ternary"; pending[pending.length - 1] = pending[pending.length - 1] - 1;
    }
  }
}

// ¿Va un espacio entre dos trozos de la misma línea?
function spaceBetween(left: constRef<Piece>, right: constRef<Piece>): boolean {
  if ((left.kind == "ternary" || right.kind == "ternary") && left.kind != "block" && right.kind != "block") return true;
  if (left.kind == "comment" || right.kind == "comment" || left.kind == "block" || right.kind == "block") return right.kind == "comment" ? true : right.spaced;
  const rightPunct: boolean = right.kind == "punct"; const leftPunct: boolean = left.kind == "punct";
  if (rightPunct && (right.text == "," || right.text == ";")) return false;
  if (rightPunct && (right.text == ")" || right.text == "]")) return false;
  if (leftPunct && (left.text == "(" || left.text == "[")) return false;
  if (leftPunct && left.text == "{" && rightPunct && right.text == "}") return false;
  if (leftPunct && (left.text == "," || left.text == ";")) return true;
  if (leftPunct && left.text == ".") return false;
  if (rightPunct && (right.text == "." || right.text == "?.")) return right.spaced && left.kind == "number";
  // `>=` puede ser el cierre de un genérico: `let x: Array<number>= …`.
  if ((leftPunct && spacedOperator(left.text)) || (rightPunct && spacedOperator(right.text))) return true;
  if (rightPunct && right.text == "{") return !(leftPunct && (left.text == "." || left.text == "@"));
  if (leftPunct && left.text == "{") return true;
  if (rightPunct && right.text == "}") return true;
  if (leftPunct && left.text == ":") return true;
  if (rightPunct && right.text == "(" && left.kind == "word" && spacedKeyword(left.text)) return true;
  if (leftPunct && (left.text == "}" || left.text == ")") && right.kind == "word") return true;
  return right.spaced;
}

// Una línea que empieza o acaba así continúa la sentencia anterior.
function continuesAtStart(piece: constRef<Piece>): boolean {
  return piece.kind == "ternary" || piece.kind == "punct" && [".", "?.", "&&", "||", "??", "+", "-", "*", "/", "%", "==", "!=", "===", "!==", "<=", ">=", "=", "=>", "|", "&"].includes(piece.text);
}
function continuesAtEnd(piece: constRef<Piece>): boolean {
  return piece.kind == "ternary" || piece.kind == "punct" && ["&&", "||", "??", "+", "-", "*", "/", "%", "==", "!=", "===", "!==", "<=", ">=", "=", "=>", "+=", "-=", "|", "&"].includes(piece.text);
}

class Formatter {
  pieces: Piece[]; output: string[];
  // Por cada bloque abierto: sangría de la línea que lo abrió y si es un switch.
  indents: number[]; kinds: string[]; levels: number[];
  constructor(pieces: Piece[]) { this.pieces = pieces; this.output = []; this.indents = []; this.kinds = []; this.levels = []; }
  // Sangría de una línea que empieza en la pieza `first`.
  lineIndent(first: number): number {
    let depth: number = this.levels.length; let at: number = first;
    // Cada cierre al principio de la línea vuelve al nivel de su apertura.
    let closing: boolean = false;
    while (at < this.pieces.length && this.pieces[at].line == this.pieces[first].line && closes(this.pieces[at]) && depth > 0) { depth = depth - 1; closing = true; at = at + 1; }
    if (closing) return this.indents[depth];
    if (depth == 0) return 0;
    const inner: number = this.levels[depth - 1];
    if (this.kinds[depth - 1] == "switch" && !(this.pieces[first].kind == "word" && (this.pieces[first].text == "case" || this.pieces[first].text == "default"))) return inner + 1;
    return inner;
  }
  format(): string {
    let at: number = 0; let previousEnd: number = -1; let continued: boolean = false; let pendingSwitch: boolean = false; let switchDepth: number = -1;
    while (at < this.pieces.length) {
      const first: number = at; const line: number = this.pieces[first].line;
      // Como mucho una línea en blanco, y ninguna al principio ni tras abrir un bloque.
      const opened: boolean = first > 0 && opens(this.pieces[first - 1]);
      const closing: boolean = closes(this.pieces[first]);
      if (previousEnd >= 0 && line > previousEnd + 1 && !opened && !closing) this.output.push("");
      let indent: number = this.lineIndent(first);
      const isComment: boolean = this.pieces[first].kind == "comment" || this.pieces[first].kind == "block";
      if (!closing && !isComment && (continued || (first > 0 && continuesAtStart(this.pieces[first])))) {
        indent = indent + 1;
      }
      let parts: string[] = []; let lineNumber: number = line;
      parts.push("  ".repeat(indent));
      // Una "línea" de salida llega hasta el salto que sigue a la última pieza:
      // una plantilla o un comentario de varias líneas no la cortan.
      // Un cierre a media línea (`f(); } else {`) vuelve a la sangría de su apertura.
      let base: number = indent;
      while (at < this.pieces.length && (at == first || this.pieces[at].line == lineNumber)) {
        const piece: Piece = this.pieces[at];
        if (at > first && spaceBetween(this.pieces[at - 1], piece)) parts.push(" ");
        parts.push(piece.kind == "block" ? blockComment(piece.text, indent) : piece.kind == "comment" ? trimEnd(piece.text) : piece.text);
        if (piece.kind == "word" && piece.text == "switch") { pendingSwitch = true; switchDepth = this.levels.length; }
        if (opens(piece)) {
          // Varias aperturas en una línea suman un solo nivel: foo({ ⏎ x ⏎ });
          this.indents.push(base); this.levels.push(base + 1);
          if (piece.text == "{" && pendingSwitch && this.levels.length == switchDepth + 1) { this.kinds.push("switch"); pendingSwitch = false; }
          else this.kinds.push(piece.text);
        } else if (closes(piece)) {
          if (this.levels.length > 0) { base = Math.min(base, this.indents[this.indents.length - 1]); this.levels.pop(); this.indents.pop(); this.kinds.pop(); }
        }
        lineNumber = piece.endLine; at = at + 1;
      }
      this.output.push(trimEnd(parts.join("")));
      const last: Piece = this.pieces[at - 1];
      if (last.kind != "comment" && last.kind != "block") continued = continuesAtEnd(last);
      else if (first != at - 1) continued = continuesAtEnd(this.pieces[at - 2]);
      previousEnd = last.endLine;
    }
    return this.output.length == 0 ? "" : this.output.join("\n") + "\n";
  }
}

function trimEnd(text: string): string { return text.trimEnd(); }
// Comentario de bloque: las líneas que empiezan por `*` se alinean con el `/*`.
function blockComment(text: string, indent: number): string {
  if (!text.includes("\n")) return text;
  let lines: string[] = []; let first: boolean = true;
  for (const line of text.split("\n")) {
    const trimmed: string = line.trim();
    if (first) lines.push(trimEnd(line));
    else if (trimmed.startsWith("*")) lines.push("  ".repeat(indent) + " " + trimmed);
    else lines.push(trimEnd(line));
    first = false;
  }
  return lines.join("\n");
}

// Sin los saltos de línea del principio y del final del fichero.
function significant(tokens: LexerToken[]): LexerToken[] {
  let from: number = 0; let to: number = tokens.length;
  if (to > 0 && tokens[to - 1].kind == "eof") to = to - 1;
  while (from < to && tokens[from].kind == "newline") from = from + 1;
  while (to > from && tokens[to - 1].kind == "newline") to = to - 1;
  return tokens.slice(from, to);
}
// Mismos tokens, en el mismo orden (las posiciones cambian).
function sameTokens(before: string, after: string): boolean {
  const left: LexerToken[] = significant(tokenizeExpanded(before).tokens); const right: LexerToken[] = significant(tokenizeExpanded(after).tokens);
  if (left.length != right.length) return false;
  for (let k: number = 0; k < left.length; k = k + 1) if (left[k].kind != right[k].kind || left[k].lexeme != right[k].lexeme) return false;
  return true;
}
// Los comentarios no son tokens: se comparan sin sus espacios.
function sameComments(before: Piece[], after: Piece[]): boolean {
  let left: string[] = []; let right: string[] = [];
  for (const piece of before) if (piece.kind == "comment" || piece.kind == "block") left.push(piece.text.split(" ").join("").split("\t").join("").split("\r").join(""));
  for (const piece of after) if (piece.kind == "comment" || piece.kind == "block") right.push(piece.text.split(" ").join("").split("\t").join("").split("\r").join(""));
  return left.join("\n") == right.join("\n");
}

export class FormatResult {
  text: string; error: string;
  constructor(text: string, error: string) { this.text = text; this.error = error; }
}
// El texto formateado; `error` si no se puede garantizar que significa lo mismo.
export function formatText(source: string): FormatResult {
  let scanner: Scanner = new Scanner(source); scanner.scan();
  if (!scanner.ok) return new FormatResult(source, "hay una cadena, plantilla o comentario sin cerrar");
  const original: Piece[] = scanner.pieces;
  markTernaries(scanner.pieces);
  let formatter: Formatter = new Formatter(scanner.pieces);
  const text: string = formatter.format();
  let again: Scanner = new Scanner(text); again.scan();
  if (!sameTokens(source, text) || !sameComments(original, again.pieces)) return new FormatResult(source, "el formato cambiaría el programa (es un fallo de etsc fmt)");
  return new FormatResult(text, "");
}

function sourceFiles(path: string): string[] {
  if (path.endsWith(".ts") || path.endsWith(".ets")) return [path];
  let result: string[] = [];
  for (const name of files(path)) {
    const inner: string = "/" + name;
    if (!(name.endsWith(".ts") || name.endsWith(".ets")) || name.endsWith(".d.ts")) continue;
    if (inner.includes("/node_modules/") || inner.includes("/.") || inner.includes("/build/")) continue;
    result.push(path + "/" + name);
  }
  result.sort();
  return result;
}

// etsc fmt [--check] [ficheros o directorios…]; `-` lee de stdin y escribe en stdout.
export function formatCommand(args: string[], usage: string): void {
  let check: boolean = false; let paths: string[] = [];
  for (const arg of args) {
    if (arg == "--check") check = true;
    else if (arg == "-" || !arg.startsWith("-")) paths.push(arg);
    else { printError(usage); exitProcess(2); }
  }
  if (paths.length == 0 || (paths.includes("-") && (paths.length > 1 || check))) { printError(usage); exitProcess(2); }
  let failures: number = 0; let changed: number = 0; let total: number = 0;
  for (const path of paths) {
    if (path != "-" && !exists(path)) { printError("etsc fmt: no existe " + path); failures = failures + 1; continue; }
    const list: string[] = path == "-" ? ["-"] : sourceFiles(path);
    for (const file of list) {
      const source: string = file == "-" ? stdinText() : readText(file);
      if (file != "-" && hostError() != "") { printError("etsc fmt: " + hostError()); failures = failures + 1; continue; }
      total = total + 1;
      const name: string = file == "-" ? "<stdin>" : file;
      const parsed = parseSource(source, name);
      if (!parsed.success) {
        setDiagnosticSource(name, source);
        for (const d of parsed.diagnostics) printError(renderDiagnostic(d.code, d.message, d.file, d.token.offset, d.endToken.endOffset));
        failures = failures + 1; continue;
      }
      const result: FormatResult = formatText(source);
      if (result.error != "") { printError("etsc fmt: " + name + ": " + result.error); failures = failures + 1; continue; }
      if (file == "-") { write(result.text); continue; }
      if (result.text == source) continue;
      changed = changed + 1;
      if (check) print(file);
      else if (!writeText(file, result.text)) { printError("etsc fmt: " + hostError()); failures = failures + 1; }
      else print("formateado: " + file);
    }
  }
  if (failures > 0 || (check && changed > 0)) exitProcess(1);
}
