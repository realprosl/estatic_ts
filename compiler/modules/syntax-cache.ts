import { AttributeKind, EdgeRole, NodeKind, attributeKindName, edgeRoleName, nodeKindName, parseAttributeKind, parseEdgeRole, parseNodeKind, ParserToken, AstNode, AstAttribute, AstEdge, ParseResult } from "../parser/index";
import { SourceResult, parseSource } from "../diag/index";
import { contentHash, readSnapshot, publishRecord, syntaxIdentity } from "../platform/index";

// Length-prefixed UTF-8 byte fields. Hydration owns fresh arrays/classes on every hit.
export function field(text: string): string { return numberToString(text.length) + ":" + text; }
export function integer(value: number): string { return field(numberToString(value)); }
class Reader {
  text: string; at: number; valid: boolean;
  constructor(text: string) { this.text = text; this.at = 0; this.valid = true; }
  // Longitud del campo que empieza en `at`; deja `at` al principio del contenido.
  size(): number {
    let size: number = 0; let digits: number = 0; const total: number = this.text.length;
    while (this.at < total) {
      const digit: number = this.text.charCodeAt(this.at) - 48;
      if (digit == 10) break;
      this.at = this.at + 1;
      if (digit < 0 || digit > 9 || digits >= 10) { this.valid = false; return -1; }
      size = size * 10 + digit; digits = digits + 1;
    }
    if (digits == 0 || this.at >= total || size > total - this.at - 1) { this.valid = false; return -1; }
    this.at = this.at + 1; return size;
  }
  take(): string {
    const size: number = this.size(); if (size < 0) return "";
    const result: string = this.text.slice(this.at, this.at + size); this.at = this.at + size; return result;
  }
  natural(): number {
    const size: number = this.size(); let value: number = 0;
    if (size <= 0 || size > 10) { this.valid = false; return 0; }
    for (let i: number = 0; i < size; i = i + 1) {
      const digit: number = this.text.charCodeAt(this.at + i) - 48;
      if (digit < 0 || digit > 9) this.valid = false;
      value = value * 10 + digit;
    }
    this.at = this.at + size;
    if (value > 2147483647) this.valid = false;
    return this.valid ? value : 0;
  }
  count(): number {
    const value: number = this.natural();
    if (value > 1000000 || value > this.text.length - this.at) { this.valid = false; return 0; }
    return value;
  }
  done(): boolean { return this.valid && this.at == this.text.length; }
}
function encodeToken(token: rc<ParserToken>): string {
  return field(token.kind) + field(token.lexeme) + integer(token.offset) + integer(token.line) + integer(token.column)
    + integer(token.endOffset) + integer(token.endLine) + integer(token.endColumn);
}
function decodeToken(reader: ref<Reader>, length: number, synthetic: boolean): rc<ParserToken> {
  const kind: string = reader.take(); const lexeme: string = reader.take();
  const offset: number = reader.natural(); const line: number = reader.natural(); const column: number = reader.natural();
  const endOffset: number = reader.natural(); const endLine: number = reader.natural(); const endColumn: number = reader.natural();
  if ((kind == "" && !synthetic) || endOffset < offset || endOffset > length || line < 1 || column < 1 || endLine < line || endColumn < 1) reader.valid = false;
  if (endLine == line && endColumn - column != endOffset - offset) reader.valid = false;
  if (endLine > line && endOffset - offset < endLine - line) reader.valid = false;
  return new ParserToken(kind, lexeme, offset, line, column, endOffset, endLine, endColumn);
}
// Los nodos apuntan a su token (los de la lista del fichero y, detrás, los que
// creó el parser) y a una tabla de nombres de clases, atributos y aristas: al
// hidratar no se repiten ni sus textos ni sus comprobaciones por cada nodo (#344).
class SyntaxPool {
  indices: Map<string, number>; entries: string[];
  constructor() { this.indices = new Map<string, number>(); this.entries = []; }
  index(entry: string): number {
    const known: Optional<number> = this.indices.get(entry); if (known.isPresent()) return known.value();
    const index: number = this.entries.length; this.indices.set(entry, index); this.entries.push(entry); return index;
  }
}
export function encodeSyntax(result: SourceResult): string {
  let tokens: SyntaxPool = new SyntaxPool(); let names: SyntaxPool = new SyntaxPool(); let order: number[] = []; let parts: string[] = [integer(result.tokens.length)];
  for (const token of result.tokens) { const text: string = encodeToken(token); parts.push(text); order.push(tokens.index(text)); }
  // Dos tokens iguales comparten entrada: se guarda la posición del primero.
  let position: number[] = []; for (let i: number = 0; i < order.length; i = i + 1) if (order[i] == position.length) position.push(i);
  const listed: number = tokens.entries.length; let nodes: string[] = [];
  for (const node of result.ast.nodes) {
    const start: number = tokens.index(encodeToken(node.start)); const end: number = tokens.index(encodeToken(node.end));
    nodes.push(integer(names.index(nodeKindName(node.kind))) + integer(start < listed ? position[start] : order.length + start - listed) + integer(end < listed ? position[end] : order.length + end - listed) + integer(node.attributes.length));
    for (const attribute of node.attributes) nodes.push(integer(names.index(attributeKindName(attribute.name))) + field(attribute.value));
    nodes.push(integer(node.edges.length));
    for (const edge of node.edges) nodes.push(integer(names.index(edgeRoleName(edge.role))) + integer(edge.node));
  }
  parts.push(integer(tokens.entries.length - listed));
  for (let i: number = listed; i < tokens.entries.length; i = i + 1) parts.push(tokens.entries[i]);
  parts.push(integer(names.entries.length)); for (const name of names.entries) parts.push(field(name));
  parts.push(integer(result.ast.root) + integer(result.ast.nodes.length));
  return parts.join("") + nodes.join("");
}
function emptySyntax(file: string): SourceResult { return new SourceResult(file, [], new ParseResult(-1, [], []), [], false); }
export function decodeSyntax(text: string, file: string, length: number): SourceResult {
  let reader: Reader = new Reader(text); let tokens: rc<ParserToken>[] = []; let nodes: rc<AstNode>[] = []; let pool: rc<ParserToken>[] = [];
  const tokenCount: number = reader.count();
  for (let i: number = 0; i < tokenCount && reader.valid; i = i + 1) {
    const token: rc<ParserToken> = decodeToken(reader, length, false);
    if (i > 0 && (token.offset) < tokens[i - 1].endOffset) reader.valid = false;
    if (i + 1 < tokenCount && token.kind == "eof") reader.valid = false;
    tokens.push(token); pool.push(token);
  }
  if (tokens.length == 0) reader.valid = false;
  else {
    const last: rc<ParserToken> = tokens[tokens.length - 1];
    if (last.kind != "eof" || last.offset != length || last.endOffset != length) reader.valid = false;
  }
  const extra: number = reader.count();
  for (let i: number = 0; i < extra && reader.valid; i = i + 1) pool.push(decodeToken(reader, length, true));
  let kinds: NodeKind[] = []; let names: AttributeKind[] = []; let roles: EdgeRole[] = []; const nameCount: number = reader.count();
  for (let i: number = 0; i < nameCount && reader.valid; i = i + 1) { const name: string = reader.take(); kinds.push(parseNodeKind(name)); names.push(parseAttributeKind(name)); roles.push(parseEdgeRole(name)); }
  const root: number = reader.natural(); const count: number = reader.count();
  for (let i: number = 0; i < count && reader.valid; i = i + 1) {
    const kindIndex: number = reader.natural(); const startIndex: number = reader.natural(); const endIndex: number = reader.natural();
    if (kindIndex >= kinds.length || startIndex >= pool.length || endIndex >= pool.length) { reader.valid = false; break; }
    const kind: NodeKind = kinds[kindIndex];
    if (kind == NodeKind.Invalid || pool[endIndex].endOffset < pool[startIndex].offset) reader.valid = false;
    let node: rc<AstNode> = new AstNode(kind, pool[startIndex], pool[endIndex]); const attributes: number = reader.count();
    for (let a: number = 0; a < attributes && reader.valid; a = a + 1) {
      const nameIndex: number = reader.natural(); const value: string = reader.take();
      if (nameIndex >= names.length || names[nameIndex] == AttributeKind.Invalid) { reader.valid = false; break; }
      node.attributes.push(new AstAttribute(names[nameIndex], value));
    }
    const edges: number = reader.count();
    for (let e: number = 0; e < edges && reader.valid; e = e + 1) {
      const roleIndex: number = reader.natural(); const index: number = reader.natural();
      if (roleIndex >= roles.length || roles[roleIndex] == EdgeRole.Invalid || index >= count || index == i) { reader.valid = false; break; }
      node.edges.push(new AstEdge(roles[roleIndex], index));
    }
    nodes.push(node);
  }
  if (!reader.done() || root >= nodes.length) return emptySyntax(file);
  if (nodes[root].kind != NodeKind.Program) return emptySyntax(file);
  // The parser allocates parents before or after children. Validate acyclicity
  // iteratively, including unattached nodes, before returning any cached arena.
  let states: number[] = []; for (const node of nodes) states.push(0);
  for (let i: number = 0; i < nodes.length; i = i + 1) {
    if (states[i] != 0) continue;
    let stack: number[] = [i]; let cursors: number[] = [0]; states[i] = 1;
    while (stack.length > 0) {
      const top: number = stack.length - 1; const index: number = stack[top]; const cursor: number = cursors[top];
      if (cursor >= nodes[index].edges.length) { states[index] = 2; stack.pop(); cursors.pop(); }
      else {
        cursors[top] = cursor + 1; const child: number = nodes[index].edges[cursor].node;
        if (states[child] == 1) return emptySyntax(file);
        if (states[child] == 0) { states[child] = 1; stack.push(child); cursors.push(0); }
      }
    }
  }
  return new SourceResult(file, tokens, new ParseResult(root, nodes, []), [], true);
}
// ETS strings count UTF-8 bytes; parser spans count UTF-16 code units.
// Match Lexer.advance without tokenizing or decoding the syntax again.
export function sourceUnits(text: string): number {
  let at: number = 0; let units: number = 0;
  while (at < text.length) {
    const byte: number = text.charCodeAt(at); let width: number = 1; let count: number = 1;
    if (byte >= 240 && byte <= 244) { width = 4; count = 2; }
    else if (byte >= 224 && byte <= 239) width = 3;
    else if (byte >= 194 && byte <= 223) width = 2;
    at = at + width; units = units + count;
  }
  return units;
}
export class FileRecord {
  // mode: con qué modo del parser se analizó (--infer-returns); el árbol es otro.
  file: string; hash: string; metadata: string; syntax: string; dependencies: string[]; mode: string;
  constructor(file: string, hash: string, metadata: string, syntax: string) {
    this.mode = ""; this.file = file; this.hash = hash; this.metadata = metadata; this.syntax = syntax; this.dependencies = [];
  }
}
export class CachedSource {
  // metadataChanged: el registro vino de la caché pero con otra fecha o tamaño
  // del fichero; hay que volver a guardarlo aunque la sintaxis no cambie.
  result: SourceResult; record: FileRecord; reused: boolean; metadataChanged: boolean;
  constructor(result: SourceResult, record: FileRecord, reused: boolean) { this.result = result; this.record = record; this.reused = reused; this.metadataChanged = false; }
}
export class SyntaxCache {
  directory: string; identity: string; mode: string; records: FileRecord[]; hits: number; misses: number; writes: number;
  constructor(directory: string = "", optionsKey: string = "") {
    this.mode = ""; this.directory = directory; this.identity = "ets-syntax-2:" + syntaxIdentity() + ":" + optionsKey;
    this.records = []; this.hits = 0; this.misses = 0; this.writes = 0;
  }
  resetStats(): void { this.hits = 0; this.misses = 0; this.writes = 0; }
  recordPath(file: string): string { return this.directory + "/" + contentHash(file) + ".record"; }
  envelope(record: FileRecord): string {
    let body: string[] = [field(this.identity + record.mode), field(record.file), field(record.hash), field(record.metadata), field(record.syntax), integer(record.dependencies.length)];
    for (const dependency of record.dependencies) body.push(field(dependency));
    // Future interface/C++/object artifacts are deliberately absent, not valid hits.
    const text: string = body.join(""); return field(contentHash(text)) + text;
  }
  readRecord(text: string, file: string, hash: string): FileRecord {
    let reader: Reader = new Reader(text); const checksum: string = reader.take();
    if (!reader.valid || checksum != contentHash(text.slice(reader.at, text.length))) return new FileRecord(file, "", "", "");
    const identity: string = reader.take(); const storedFile: string = reader.take(); const storedHash: string = reader.take();
    const metadata: string = reader.take(); const syntax: string = reader.take(); const count: number = reader.count();
    let record: FileRecord = new FileRecord(file, storedHash, metadata, syntax);
    for (let i: number = 0; i < count && reader.valid; i = i + 1) record.dependencies.push(reader.take());
    if (!reader.done() || identity != this.identity + this.mode || file != storedFile || storedHash != hash) record.hash = "";
    return record;
  }
  getOrParseModule(file: string, source: string, metadata: string): rc<CachedSource> {
    // Always verify exact bytes, even when size/mtime/ctime are unchanged.
    const hash: string = contentHash(source); let record: FileRecord = new FileRecord(file, "", "", "");
    for (const existing of this.records) { if (existing.file == file && existing.hash == hash && existing.mode == this.mode) record = existing; }
    if (record.hash == "" && this.directory != "") {
      const snapshot: string[] = readSnapshot(this.recordPath(file));
      if (snapshot[1] == "") record = this.readRecord(snapshot[0], file, hash);
    }
    if (record.hash == hash) {
      record.mode = this.mode;
      const restored: SourceResult = decodeSyntax(record.syntax, file, sourceUnits(source));
      if (restored.parsed) {
        this.hits = this.hits + 1; const changed: boolean = record.metadata != metadata; record.metadata = metadata;
        let hit: rc<CachedSource> = new CachedSource(restored, record, true); hit.metadataChanged = changed; return hit;
      }
    }
    const result: SourceResult = parseSource(source, file); this.misses = this.misses + 1;
    record = new FileRecord(file, hash, metadata, result.success ? encodeSyntax(result) : ""); record.mode = this.mode;
    return new CachedSource(result, record, false);
  }
  save(record: FileRecord): void {
    if (record.syntax == "") return;
    let found: boolean = false;
    for (let i: number = 0; i < this.records.length; i = i + 1) {
      if (this.records[i].file == record.file) { this.records[i] = record; found = true; break; }
    }
    if (!found) this.records.push(record);
    if (this.directory == "") return;
    const text: string = this.envelope(record); const previous: string[] = readSnapshot(this.recordPath(record.file));
    if (previous[1] == "" && previous[0] == text) return;
    if (publishRecord(this.recordPath(record.file), text)) this.writes = this.writes + 1;
  }
}
