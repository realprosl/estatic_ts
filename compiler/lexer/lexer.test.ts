import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { buildLoader } from "../modules/build.ts";
import { golden as compareGolden } from "../build/golden.ts";
import { templateCases, invalidTemplateCases } from "../../test/fixtures/templates.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const directory = mkdtempSync(join(root, "build-lexer-test-"));
let binary = "";
// Los tokens de referencia: antes se comparaban con el lexer de stage 0 (#140).
const GOLDEN = join(root, "compiler/lexer/lexer.golden.json");
const golden = (name: string, value: unknown) => compareGolden(GOLDEN, name, value);

before(async () => {
  // Compilación nativa obligatoria: evaluar el lexer como JavaScript no probaría el autoalojamiento.
  binary = await buildLoader(join(directory, "binary"), "compiler/lexer/demo.ts", true);
});
after(() => rmSync(directory, { recursive: true, force: true }));

function native(source?: string): { tokens: unknown[]; diagnostics: any[] } {
  return JSON.parse(execFileSync(binary, source === undefined ? [] : [source], { encoding: "utf8", timeout: 5000, maxBuffer: 16 * 1024 * 1024 }));
}

const fixtures: [string, string][] = [
  ["update operators", 'i++ + ++j; i-- - --j; + +i; - -i;'],
  ["update newline and comment boundary", 'i\n++j; i/*\n*/--j;'],
  ["empty", ""],
  ["declaration", "let total: number = 42;"],
  ["all host keywords", "let const function interface class new return if else while for break continue extends export true false out async await using number string boolean void type satisfies as enum switch case default of in delete instanceof typeof readonly union import private public protected static"],
  ["prototype names", "constructor prototype toString __proto__ match when"],
  ["identifiers", "foo _private X12 name0"],
  ["decimal numbers", "0 42 3.14 1_000 12_34.56_78"],
  ["numeric prefixes", "0xFF 0X1a 0o77 0O17 0b101 0B11 0xFF_FF"],
  ["numeric boundaries", "0x 0b2 0o8 0x12g 1. 1e3 .5"],
  ["quoted strings", String.raw`'hello' "with \"quote\"" 'a\nb\tc\r'`],
  ["unknown escapes", String.raw`"\q\u0041\0"`],
  ["control and unicode escapes (#248)", String.raw`"\b\f\v\0\x41\u{1F600}\uD83D\uDE00\u{110000}" 'a\
b'`],
  ["unicode strings", 'const text:string="España 🙂 漢字"; print(text);'],
  ["unicode comments", '// 🙂 España\nprint("é");'],
  ["raw template", '`hello ${value}`'],
  ["nested templates", '`outer ${`inner ${value}`} end`'],
  ["template literal braces", '`function x(){return {value:7};}`'],
  ["escaped backtick", '`a\\`b`'],
  ["arithmetic and logical operators", "+ - * / % == != < > <= >= && || ! ?? ?. =>"],
  ["compound operators", "+= -= *= /= %= **= &= |= ^= <<= >>= ..."],
  ["shifts stay separate", "<< >> >>> === !=="],
  ["punctuation", "({[]}),;:.?@|&^~"],
  ["line comments", "let x=1; // comment\nprint(x);"],
  ["block comments", "a/* line\nnext */b"],
  ["newlines in blocks", "function run(){\nprint(1)\nreturn 2\n}"],
  ["parenthesized multiline", "print(\n1 +\n2\n)"],
  ["array multiline", "const x=[\n1,\n2\n]"],
  ["multiline chains", "items\n .filter(x=>true)\n .map(x=>x)"],
  ["multiline operator", "value\n + 2\nprint(value)"],
  ["CRLF and tabs", "let x=1;\r\n\tprint(x);\r\n"],
  ["vertical whitespace", "a\v\fb"],
  ["unicode whitespace", "\uFEFFlet\u00a0x\u2003=\u30001;\u2028print(x);"],
  ["trailing whitespace", "answer \n \n"],
  ["unmatched brackets terminate", ")] } ( ["],
];

for (const [name, template] of templateCases) test(`bootstrap lexer templates: ${name}`, () => {
  const source = template + '; const after=9;'; const actual = native(source);
  assert.deepEqual(actual.diagnostics, []);
  const token = actual.tokens[0] as any;
  assert.equal(token.kind, "template"); assert.equal(token.lexeme, template.slice(1, -1));
  assert.equal(token.span.start.offset, 0); assert.equal(token.span.end.offset, template.length);
  golden("template: " + name, actual.tokens);
  assert.ok(actual.tokens.some((token: any) => token.kind === "identifier" && token.lexeme === "after"));
});
for (const [name, source, message] of invalidTemplateCases) test(`bootstrap lexer templates reject: ${name}`, () => {
  const actual = native(source); assert.equal(actual.diagnostics.length, 1);
  assert.equal(actual.diagnostics[0].message, message);
  assert.deepEqual(actual.diagnostics[0].span, { start: { offset: 0, line: 1, column: 1 }, end: { offset: source.length, line: source.split("\n").length, column: source.length - source.lastIndexOf("\n") } });
  golden("template reject: " + name, actual.diagnostics);
});
test("bootstrap lexer templates bound context depth and keep EOF in source", () => {
  const boundary = '`${'.repeat(64) + 'value' + '}`'.repeat(64);
  const accepted = native(boundary); assert.deepEqual(accepted.diagnostics, []);
  golden("template depth 64", accepted.tokens);
  const source = '`outer ${'.repeat(100) + 'value' + '}`'.repeat(100);
  const actual = native(source); assert.equal(actual.diagnostics.length, 1);
  assert.equal(actual.diagnostics[0].message, "Límite de anidamiento de templates (128)");
  assert.equal((actual.tokens.at(-1) as any).span.end.offset, source.length);
});

// Propiedades que el dialecto fija por encima de TypeScript.
const properties = new Map<string, (tokens: any[]) => boolean>([
  // === y !== son == y !=.
  ["shifts stay separate", tokens => tokens.some(t => t.kind === "==") && tokens.some(t => t.kind === "!=")],
  // #210: 1e3 es un único número.
  ["numeric boundaries", tokens => tokens.some(t => t.kind === "number" && t.lexeme === "1e3")],
  // `out` ya no es palabra clave del dialecto (se usa ref<T>).
  ["all host keywords", tokens => tokens.some(t => t.kind === "identifier" && t.lexeme === "out") && !tokens.some(t => t.kind === "out")],
]);
for (const [name, source] of fixtures) test(`bootstrap lexer tokens: ${name}`, () => {
  const actual = native(source);
  assert.deepEqual(actual.diagnostics, []);
  const property = properties.get(name); if (property) assert.ok(property(actual.tokens), JSON.stringify(actual.tokens));
  golden(name, actual.tokens);
});

for (const [name, source] of [
  ["unknown symbol", "#"],
  ["unclosed string", '"not closed'],
  ["newline in string", '"first\nsecond'],
  ["unclosed template", '`not closed'],
  ["several errors", '# "not closed\n? #'],
] as const) test(`bootstrap lexer native diagnostics: ${name}`, () => {
  const actual = native(source); assert.ok(actual.diagnostics.length > 0); golden("diagnostics: " + name, actual.diagnostics);
  const eof = actual.tokens.at(-1) as any; assert.equal(eof.kind, "eof");assert.ok(eof.span.end.offset <= source.length);
});

test("bootstrap lexer: unclosed block comment is explicitly diagnosed", () => {
  const result = native("/* open");assert.equal(result.diagnostics[0].message, "Comentario sin cerrar");
  assert.deepEqual(result.diagnostics[0].span, { start: { offset: 0, line: 1, column: 1 }, end: { offset: 7, line: 1, column: 8 } });
});
test("bootstrap lexer: trailing escape never advances past EOF", () => {
  const source = '"escape\\';const result = native(source);assert.equal(result.diagnostics[0].message, "Cadena sin cerrar");
  assert.equal(result.diagnostics[0].span.end.offset, source.length);
});
test("bootstrap lexer: astral unexpected symbol is one diagnostic with UTF-16 span", () => {
  const result = native("🙂");assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0].message, "Carácter inesperado '🙂'");assert.equal(result.diagnostics[0].span.end.offset, 2);
});
test("bootstrap lexer: demo calls the inspection function with its default example", () => {
  assert.deepEqual(native().tokens, native("const answer: number = 42;\nprint(answer);").tokens);
});
test("bootstrap lexer: implementation tokenizes its own ETS source", () => {
  const source = readFileSync(join(root, "compiler/lexer/lexer.ts"), "utf8");
  const result = native(source);assert.deepEqual(result.diagnostics, []);
  // Los lexemas aparecen en orden en la fuente y el último token es eof al final.
  let at = 0;for (const token of result.tokens as any[]) { if (token.kind === "eof") break; assert.ok(token.span.start.offset >= at, JSON.stringify(token)); at = token.span.end.offset; }
  assert.equal((result.tokens.at(-1) as any).kind, "eof");
});
test("bootstrap lexer: isolated graph has no other compiler modules", () => {
  // lexer.ts no importa nada; demo.ts solo el lexer, estatic:process/args y estatic:fs.
  const imports = (file: string) => [...readFileSync(join(root, "compiler/lexer", file), "utf8").matchAll(/^import .* from "([^"]+)";/gm)].map(m => m[1]);
  assert.deepEqual(imports("lexer.ts"), []);assert.deepEqual(imports("demo.ts"), ["./lexer", "estatic:process/args", "estatic:fs"]);
  const sources = readdirSync(join(root, "compiler/lexer")).filter(file => (file.endsWith(".ts")&&!file.endsWith(".test.ts")&&file!=="run.ts")).sort();
  // index.ts es la API pública del módulo (#177).
  assert.deepEqual(sources, ["demo.ts", "index.ts", "lexer.ts"]);
});
test("bootstrap lexer: deterministic generated ASCII corpus", () => {
  const pieces = ["alpha", "123", '"hello"', "const", "=>", "+=", "...", "0xFF", ";", "/*x*/", "//x\n", " ", "\n", "(", ")", "[", "]", "{", "}"];
  let seed = 41831;
  for (let run = 0; run < 40; run++) {
    const parts: string[] = [];
    for (let i = 0; i < 25; i++) { seed = (seed * 16807) % 2147483647;parts.push(pieces[seed % pieces.length]); }
    const source = parts.join(" ");golden("corpus " + run, native(source).tokens);
  }
});
// Literales /patrón/flags frente a la división (solo en el lexer nativo).
test("lexer: /patrón/flags frente a la división", () => {
  const kinds = (source: string) => (native(source).tokens as any[]).map((t: any) => t.kind + (t.kind === "regex" ? ":" + t.lexeme : ""));
  assert.deepEqual(kinds("a / b / c"), ["identifier", "/", "identifier", "/", "identifier", "eof"]);
  assert.deepEqual(kinds("x = /a[/]b\\/c/gi;"), ["identifier", "=", "regex:/a[/]b\\/c/gi", ";", "eof"]);
  assert.deepEqual(kinds("f(/\\d+/, (n) / 2)"), ["identifier", "(", "regex:/\\d+/", ",", "(", "identifier", ")", "/", "number", ")", "eof"]);
});
test("lexer: identificadores Unicode (#492)", () => {
  const result = native("const año: number = 1; const número = año + π + 変数;");
  assert.deepEqual(result.diagnostics, []);
  const ids = (result.tokens as any[]).filter((t: any) => t.kind === "identifier").map((t: any) => t.lexeme);
  assert.deepEqual(ids, ["año", "número", "año", "π", "変数"]);
  for (const sym of ["×", "÷", "¡", "🙂"]) {
    const bad = native(sym);
    assert.equal(bad.diagnostics.length, 1, sym);
    assert.equal(bad.diagnostics[0].message, `Carácter inesperado '${sym}'`);
  }
});
