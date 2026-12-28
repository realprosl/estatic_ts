// Presentación de diagnósticos al estilo de rustc:
//
//   error[checker]: El tipo 'ProcessReadable' no declara el miembro 'end'
//     --> src/main.ts:12:17
//      |
//   12 |   process.stdin.end();
//      |   ^^^^^^^^^^^^^^^^^
//      |
//      = ayuda: los streams de lectura solo tienen .on(...)
//
// Las posiciones llegan como offsets en unidades UTF-16 (los del lexer); aquí
// se pasan a bytes y a línea:columna, con la columna en caracteres. Un mensaje puede
// llevar líneas extra "\nayuda: ..." o "\nnota: ..." que se muestran debajo.
import {readText,exists,terminal,environment,environmentDefined,currentDirectory} from "../platform/index";
import { jsonObjectGet, jsonAsString, jsonIsObject, jsonIsString } from "estatic:json";

let colorDecided=false;let colorOn=false;
function colors():boolean{
 if(!colorDecided){colorDecided=true;colorOn=terminal()&&!environmentDefined("NO_COLOR")&&environment("TERM")!="dumb";}
 return colorOn;
}
function paint(text:string,code:string):string{return colors()?"["+code+"m"+text+"[0m":text;}

let cachedFile="";let cachedText="";
// #155: --stdin-file: el texto del editor sustituye al del disco.
let overrideFile="";let overrideText="";
export function setDiagnosticSource(file:string,text:string):void{overrideFile=file;overrideText=text;cachedFile="";}
function sourceText(file:string):string{
 if(file!=""&&file==overrideFile)return overrideText;
 if(file!=cachedFile){cachedFile=file;cachedText=((file!=""&&exists(file))?readText(file):"");}
 return cachedText;
}
function continuation(code:number):boolean{return code>=128&&code<192;}
// Offset en unidades UTF-16 -> índice en bytes UTF-8 (las cadenas son bytes).
export function byteIndex(text:string,units:number):number{
 let index=0;let count=0;
 while(index<text.length&&count<units){const c=text.charCodeAt(index);index=index+1;if(continuation(c))continue;count=count+((c>=240)?2:1);}
 while(index<text.length&&continuation(text.charCodeAt(index)))index=index+1;
 return index;
}
export function displayPath(file:string):string{
 const cwd=currentDirectory();if(cwd!=""&&file.startsWith(cwd+"/"))return file.slice(cwd.length+1,file.length);return file;
}
// "PARSER_ERROR" -> "parser"; los códigos propios (E4210, IR_INVALID) se dejan.
function codeLabel(code:string):string{
 if(code.endsWith("_ERROR"))return code.slice(0,code.length-6).toLowerCase();return code;
}
function repeat(text:string,count:number):string{let result="";for(let k:number=0;k<count;k=k+1)result=result+text;return result;}

// --- Catálogo de mensajes (messages/<idioma>.json) ------------------------
// Idioma: ESTC_LANG (es, en...), por defecto español. Si falta una entrada en
// ese idioma se usa la española, y si no hay catálogo, el texto que escribió
// la fase (siempre en español).
let catalogRoot="";let catalogLoaded=false;
let catalog:JsonValue=JSON.parseValue("{}");let fallbackCatalog:JsonValue=JSON.parseValue("{}");
export function setDiagnosticCatalog(root:string):void{catalogRoot=root;catalogLoaded=false;}
export function diagnosticLanguage():string{const lang=environment("ESTC_LANG");return lang==""?"es":lang;}
function loadCatalog():void{
 if(catalogLoaded)return;catalogLoaded=true;if(catalogRoot=="")return;
 const spanish=catalogRoot+"/messages/es.json";if(exists(spanish))fallbackCatalog=JSON.parseValue(readText(spanish));
 const chosen=catalogRoot+"/messages/"+diagnosticLanguage()+".json";catalog=(exists(chosen)?JSON.parseValue(readText(chosen)):fallbackCatalog);
}
function hasEntry(key:string):boolean{loadCatalog();return jsonIsObject(jsonObjectGet(catalog,key))||jsonIsObject(jsonObjectGet(fallbackCatalog,key));}
// Campo de una entrada: primero en el idioma elegido, después en español.
function catalogText(key:string,field:string):string{
 loadCatalog();const own=jsonObjectGet(jsonObjectGet(catalog,key),field);if(jsonIsString(own))return jsonAsString(own);
 const spanish=jsonObjectGet(jsonObjectGet(fallbackCatalog,key),field);if(jsonIsString(spanish))return jsonAsString(spanish);return "";
}
function uiText(field:string,fallback:string):string{const text=catalogText("_ui",field);return text==""?fallback:text;}
// "tok:<tipo>:<lexema>" -> descripción del token en el idioma ("el final del fichero"...).
function describeToken(value:string):string{
 const rest=value.slice(4,value.length);const colon=rest.indexOf(":",0);const kind=colon<0?rest:rest.slice(0,colon);const lexeme=colon<0?"":rest.slice(colon+1,rest.length);
 let template=catalogText("_tokens",kind);if(template=="")template=catalogText("_tokens","lexeme");if(template=="")return "'"+lexeme+"'";
 return template.split("{0}").join(lexeme);
}
function fill(template:string,names:string[],values:string[]):string{
 let text=template;for(let k:number=0;k<names.length;k=k+1){const value=values[k].startsWith("tok:")?describeToken(values[k]):values[k];text=text.split("{"+names[k]+"}").join(value);}
 return text;
}
// Códigos con explicación larga vistos en esta compilación (para el resumen).
let explainable:string[]=[];
// Explicación larga para `etsc --explain CÓDIGO`.
export function explainCode(code:string):string{
 const text=catalogText(code,"explicacion");if(text!="")return code+": "+catalogText(code,"mensaje")+"\n\n"+text;
 return uiText("sin_explicacion","No hay explicación para '{codigo}'.").split("{codigo}").join(code);
}
class RelatedSpan {
  file: string; start: number; end: number; message: string;
  constructor(file: string, start: number, end: number, message: string) {
    this.file = file; this.start = start; this.end = end; this.message = message;
  }
}

class FixSuggestion {
  file: string; start: number; end: number; replacement: string; message: string;
  constructor(file: string, start: number, end: number, replacement: string, message: string) {
    this.file = file; this.start = start; this.end = end; this.replacement = replacement; this.message = message;
  }
}

class ResolvedDiagnostic {
  headline: string;
  primaryLabel: string;
  notes: string[];
  related: RelatedSpan[];
  suggestions: FixSuggestion[];
  constructor(headline: string, primaryLabel: string, notes: string[], related: RelatedSpan[], suggestions: FixSuggestion[]) {
    this.headline = headline;
    this.primaryLabel = primaryLabel;
    this.notes = notes;
    this.related = related;
    this.suggestions = suggestions;
  }
}

class LineSpan {
  line: number; lineStart: number; lineEnd: number; column: number;
  constructor(line: number, lineStart: number, lineEnd: number, column: number) {
    this.line = line; this.lineStart = lineStart; this.lineEnd = lineEnd; this.column = column;
  }
}

function parseDecimal(text: string): number {
  let sign: number = 1;
  let at: number = 0;
  if (text.startsWith("-")) { sign = -1; at = 1; }
  let val: number = 0;
  for (; at < text.length; at = at + 1) {
    const d: number = text.charCodeAt(at) - 48;
    if (d < 0 || d > 9) return -1;
    val = val * 10 + d;
  }
  return val * sign;
}

function parseRelatedValue(raw: string): RelatedSpan {
  const c1: number = raw.indexOf(":", 0);
  if (c1 < 0) return new RelatedSpan("", -1, -1, "");
  const c2: number = raw.indexOf(":", c1 + 1);
  if (c2 < 0) return new RelatedSpan("", -1, -1, "");
  const c3: number = raw.indexOf(":", c2 + 1);
  if (c3 < 0) return new RelatedSpan("", -1, -1, "");
  const start: number = parseDecimal(raw.slice(0, c1));
  const end: number = parseDecimal(raw.slice(c1 + 1, c2));
  const fileLen: number = parseDecimal(raw.slice(c2 + 1, c3));
  if (fileLen < 0 || c3 + 1 + fileLen > raw.length) return new RelatedSpan("", -1, -1, "");
  const file: string = raw.slice(c3 + 1, c3 + 1 + fileLen);
  const message: string = raw.slice(c3 + 1 + fileLen, raw.length);
  return new RelatedSpan(file, start, end, message);
}

function parseSuggestionValue(raw: string): FixSuggestion {
  const c1: number = raw.indexOf(":", 0);
  if (c1 < 0) return new FixSuggestion("", -1, -1, "", "");
  const c2: number = raw.indexOf(":", c1 + 1);
  if (c2 < 0) return new FixSuggestion("", -1, -1, "", "");
  const c3: number = raw.indexOf(":", c2 + 1);
  if (c3 < 0) return new FixSuggestion("", -1, -1, "", "");
  const start: number = parseDecimal(raw.slice(0, c1));
  const end: number = parseDecimal(raw.slice(c1 + 1, c2));
  const fileLen: number = parseDecimal(raw.slice(c2 + 1, c3));
  const afterFile: number = c3 + 1 + fileLen;
  if (fileLen < 0 || afterFile > raw.length) return new FixSuggestion("", -1, -1, "", "");
  const file: string = raw.slice(c3 + 1, afterFile);
  const c4: number = raw.indexOf(":", afterFile);
  if (c4 < 0) return new FixSuggestion("", -1, -1, "", "");
  const repLen: number = parseDecimal(raw.slice(afterFile, c4));
  const afterRep: number = c4 + 1 + repLen;
  if (repLen < 0 || afterRep > raw.length) return new FixSuggestion("", -1, -1, "", "");
  const replacement: string = raw.slice(c4 + 1, afterRep);
  const message: string = raw.slice(afterRep, raw.length);
  return new FixSuggestion(file, start, end, replacement, message);
}

function lineSpanAt(text: string, pos: number): LineSpan {
  let line: number = 1;
  let lineStart: number = 0;
  const clamped: number = pos < 0 ? 0 : (pos > text.length ? text.length : pos);
  for (let k: number = 0; k < clamped; k = k + 1) {
    if (text.charCodeAt(k) == 10) { line = line + 1; lineStart = k + 1; }
  }
  let lineEnd: number = lineStart;
  while (lineEnd < text.length && text.charCodeAt(lineEnd) != 10) lineEnd = lineEnd + 1;
  let column: number = 1;
  for (let k: number = lineStart; k < clamped; k = k + 1) {
    if (!continuation(text.charCodeAt(k))) column = column + 1;
  }
  return new LineSpan(line, lineStart, lineEnd, column);
}

function indentBefore(text: string, lineStart: number, pos: number): string {
  let pad: string = "";
  for (let k: number = lineStart; k < pos && k < text.length; k = k + 1) {
    const c: number = text.charCodeAt(k);
    if (c == 9) pad = pad + "\t";
    else if (!continuation(c)) pad = pad + " ";
  }
  return pad;
}

function spanWidth(text: string, start: number, stop: number): number {
  let width: number = 0;
  for (let k: number = start; k < stop && k < text.length; k = k + 1) {
    if (!continuation(text.charCodeAt(k))) width = width + 1;
  }
  return width < 1 ? 1 : width;
}

function resolveStructured(code: string, message: string): ResolvedDiagnostic {
  const parts: string[] = message.split("\n");
  let notes: string[] = [];
  let names: string[] = [];
  let values: string[] = [];
  let variant: string = "";
  let primaryLabel: string = "";
  let related: RelatedSpan[] = [];
  let suggestions: FixSuggestion[] = [];

  for (let k: number = 1; k < parts.length; k = k + 1) {
    const line: string = parts[k];
    if (line == "") continue;
    if (line.startsWith("\t")) {
      const equal: number = line.indexOf("=", 0);
      if (equal < 0) continue;
      const name: string = line.slice(1, equal);
      const value: string = line.slice(equal + 1, line.length);
      if (name == "_variante") variant = value;
      else if (name == "_etiqueta") primaryLabel = value;
      else if (name == "_relacion") {
        const parsed: RelatedSpan = parseRelatedValue(value);
        if (parsed.file != "" && parsed.start >= 0) related.push(parsed);
      } else if (name == "_sugerencia") {
        const parsedFix: FixSuggestion = parseSuggestionValue(value);
        if (parsedFix.file != "" && parsedFix.start >= 0) suggestions.push(parsedFix);
      } else {
        names.push(name);
        values.push(value);
      }
      continue;
    }
    notes.push(line);
  }

  let headline: string = parts[0];
  const key: string = variant == "" ? code : code + "/" + variant;
  if (catalogText(key, "mensaje") != "") {
    headline = fill(catalogText(key, "mensaje"), names, values);
    notes = [];
    if (catalogText(key, "ayuda") != "") notes.push("ayuda: " + fill(catalogText(key, "ayuda"), names, values));
    if (catalogText(key, "nota") != "") notes.push("nota: " + fill(catalogText(key, "nota"), names, values));
    if (primaryLabel == "" && catalogText(key, "etiqueta") != "") {
      primaryLabel = fill(catalogText(key, "etiqueta"), names, values);
    }
  } else {
    if (catalogText(code, "ayuda") != "") notes.push("ayuda: " + fill(catalogText(code, "ayuda"), names, values));
    if (catalogText(code, "nota") != "") notes.push("nota: " + fill(catalogText(code, "nota"), names, values));
    if (primaryLabel == "" && catalogText(code, "etiqueta") != "") {
      primaryLabel = fill(catalogText(code, "etiqueta"), names, values);
    }
  }
  if (primaryLabel != "") primaryLabel = fill(primaryLabel, names, values);
  for (let i: number = 0; i < related.length; i = i + 1) {
    related[i].message = fill(related[i].message, names, values);
  }
  for (let i: number = 0; i < suggestions.length; i = i + 1) {
    suggestions[i].message = fill(suggestions[i].message, names, values);
  }
  return new ResolvedDiagnostic(headline, primaryLabel, notes, related, suggestions);
}

// Mensaje resuelto: [titular, anotaciones…] ("ayuda: …", "nota: …").
function resolvedMessage(code: string, message: string): string[] {
  const structured: ResolvedDiagnostic = resolveStructured(code, message);
  let resolved: string[] = [structured.headline];
  for (const note of structured.notes) resolved.push(note);
  return resolved;
}
// El mensaje de un diagnóstico en texto, con sus datos ya puestos y una línea por anotación.
export function plainDiagnostic(code: string, message: string): string { return resolvedMessage(code, message).join("\n"); }
// Los códigos W son avisos: no impiden compilar.
function warningCode(code: string): boolean { return code.startsWith("W"); }

function renderRelatedLine(text: string, item: RelatedSpan, gutterWidth: number, showSourceLine: boolean): string {
  const sStart: number = byteIndex(text, item.start);
  const sEndRaw: number = item.end > item.start ? byteIndex(text, item.end) : sStart + 1;
  const info: LineSpan = lineSpanAt(text, sStart);
  const stop: number = sEndRaw > info.lineEnd ? info.lineEnd : sEndRaw;
  const pad: string = indentBefore(text, info.lineStart, sStart);
  const width: number = spanWidth(text, sStart, stop);
  const lineLabel: string = numberToString(info.line);
  const numPad: string = repeat(" ", gutterWidth - lineLabel.length);
  const gutter: string = repeat(" ", gutterWidth);
  const suffix: string = item.message != "" ? " " + paint(item.message, "1;34") : "";
  let out: string = "";
  if (showSourceLine) {
    out = out + "\n" + paint(numPad + lineLabel + " |", "1;34") + " " + text.slice(info.lineStart, info.lineEnd);
  }
  out = out + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("-", width), "1;34") + suffix;
  return out;
}

function renderSuggestion(fix: FixSuggestion, gutterWidth: number): string {
  const text: string = sourceText(fix.file);
  const gutter: string = repeat(" ", gutterWidth);
  const helpLabel: string = uiText("ayuda", "ayuda");
  let out: string = "\n" + gutter + " " + paint("=", "1;34") + " " + paint(helpLabel + ":", "1") + " " + fix.message;
  if (text == "" || fix.start < 0) return out;
  const sStart: number = byteIndex(text, fix.start);
  const sEnd: number = fix.end > fix.start ? byteIndex(text, fix.end) : sStart;
  const info: LineSpan = lineSpanAt(text, sStart);
  if (sEnd > info.lineEnd) return out;
  const patched: string = text.slice(info.lineStart, sStart) + fix.replacement + text.slice(sEnd, info.lineEnd);
  const pad: string = indentBefore(text, info.lineStart, sStart);
  const repWidth: number = spanWidth(fix.replacement, 0, fix.replacement.length);
  const lineLabel: string = numberToString(info.line);
  const numPad: string = repeat(" ", gutterWidth - lineLabel.length);
  out = out + "\n" + gutter + " " + paint("|", "1;34");
  out = out + "\n" + paint(numPad + lineLabel + " |", "1;34") + " " + patched;
  out = out + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("+", repWidth), "1;32");
  return out;
}

export function renderDiagnostic(code: string, message: string, file: string, start: number, end: number): string {
  const resolved: ResolvedDiagnostic = resolveStructured(code, message);
  const headline: string = resolved.headline;
  const notes: string[] = resolved.notes;
  if (catalogText(code, "explicacion") != "" && !explainable.includes(code)) explainable.push(code);
  const tone: string = warningCode(code) ? "1;33" : "1;31";
  let rendered: string = paint((warningCode(code) ? uiText("aviso", "aviso") : uiText("error", "error")) + "[" + codeLabel(code) + "]", tone) + paint(": " + headline, "1");
  const text: string = sourceText(file);
  if (text != "" && start >= 0) {
    const from: number = byteIndex(text, start);
    end = (end > start) ? byteIndex(text, end) : from;
    start = from;
  }
  if (text == "" || start < 0 || start > text.length) {
    if (file != "") rendered = rendered + "\n  " + paint("-->", "1;34") + " " + displayPath(file);
    for (const note of notes) rendered = rendered + "\n  " + paint("=", "1;34") + " " + noteText(note);
    return rendered;
  }

  const primary: LineSpan = lineSpanAt(text, start);
  let stop: number = (end > start) ? end : start + 1;
  if (stop > primary.lineEnd) stop = primary.lineEnd;
  const pad: string = indentBefore(text, primary.lineStart, start);
  const width: number = spanWidth(text, start, stop);

  // Calcula el ancho máximo de línea (principal + secundarias del mismo archivo + sugerencias).
  let gutterWidth: number = numberToString(primary.line).length;
  let beforeSameFile: RelatedSpan[] = [];
  let sameLineRelated: RelatedSpan[] = [];
  let afterSameFile: RelatedSpan[] = [];
  let otherFileRelated: RelatedSpan[] = [];

  for (const rel of resolved.related) {
    if (rel.file == file) {
      const rInfo: LineSpan = lineSpanAt(text, byteIndex(text, rel.start));
      const len: number = numberToString(rInfo.line).length;
      if (len > gutterWidth) gutterWidth = len;
      if (rInfo.line < primary.line) beforeSameFile.push(rel);
      else if (rInfo.line == primary.line) sameLineRelated.push(rel);
      else afterSameFile.push(rel);
    } else if (sourceText(rel.file) != "") {
      const otherText: string = sourceText(rel.file);
      const oInfo: LineSpan = lineSpanAt(otherText, byteIndex(otherText, rel.start));
      const len: number = numberToString(oInfo.line).length;
      if (len > gutterWidth) gutterWidth = len;
      otherFileRelated.push(rel);
    }
  }
  for (const fix of resolved.suggestions) {
    const fText: string = sourceText(fix.file);
    if (fText != "") {
      const fInfo: LineSpan = lineSpanAt(fText, byteIndex(fText, fix.start));
      const len: number = numberToString(fInfo.line).length;
      if (len > gutterWidth) gutterWidth = len;
    }
  }

  const lineLabel: string = numberToString(primary.line);
  const numPad: string = repeat(" ", gutterWidth - lineLabel.length);
  const gutter: string = repeat(" ", gutterWidth);

  rendered = rendered + "\n" + gutter + paint("--> ", "1;34") + displayPath(file) + ":" + lineLabel + ":" + numberToString(primary.column);
  rendered = rendered + "\n" + gutter + " " + paint("|", "1;34");

  // Ubicaciones secundarias en líneas anteriores del mismo fichero.
  let lastRenderedLine: number = -1;
  for (const rel of beforeSameFile) {
    const rLine: number = lineSpanAt(text, byteIndex(text, rel.start)).line;
    if (lastRenderedLine > 0 && rLine > lastRenderedLine + 1) rendered = rendered + "\n" + paint("...", "1;34");
    rendered = rendered + renderRelatedLine(text, rel, gutterWidth, rLine != lastRenderedLine);
    lastRenderedLine = rLine;
  }
  if (lastRenderedLine > 0 && primary.line > lastRenderedLine + 1) {
    rendered = rendered + "\n" + paint("...", "1;34");
  }

  const primarySuffix: string = resolved.primaryLabel != "" ? " " + paint(resolved.primaryLabel, tone) : "";
  rendered = rendered + "\n" + paint(numPad + lineLabel + " |", "1;34") + " " + text.slice(primary.lineStart, primary.lineEnd);
  rendered = rendered + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("^", width), tone) + primarySuffix;

  // Ubicaciones secundarias en la misma línea.
  for (const rel of sameLineRelated) {
    rendered = rendered + renderRelatedLine(text, rel, gutterWidth, false);
  }

  // Ubicaciones secundarias en líneas posteriores del mismo fichero.
  lastRenderedLine = primary.line;
  for (const rel of afterSameFile) {
    const rLine: number = lineSpanAt(text, byteIndex(text, rel.start)).line;
    if (rLine > lastRenderedLine + 1) rendered = rendered + "\n" + paint("...", "1;34");
    rendered = rendered + renderRelatedLine(text, rel, gutterWidth, rLine != lastRenderedLine);
    lastRenderedLine = rLine;
  }

  // Ubicaciones secundarias en otros ficheros.
  for (const rel of otherFileRelated) {
    const otherText: string = sourceText(rel.file);
    const oInfo: LineSpan = lineSpanAt(otherText, byteIndex(otherText, rel.start));
    rendered = rendered + "\n" + gutter + paint("::: ", "1;34") + displayPath(rel.file) + ":" + numberToString(oInfo.line) + ":" + numberToString(oInfo.column);
    rendered = rendered + "\n" + gutter + " " + paint("|", "1;34");
    rendered = rendered + renderRelatedLine(otherText, rel, gutterWidth, true);
  }

  if (notes.length > 0 || resolved.suggestions.length > 0) {
    rendered = rendered + "\n" + gutter + " " + paint("|", "1;34");
    for (const note of notes) rendered = rendered + "\n" + gutter + " " + paint("=", "1;34") + " " + noteText(note);
    for (const fix of resolved.suggestions) rendered = rendered + renderSuggestion(fix, gutterWidth);
  }
  return rendered;
}
// "ayuda: texto" -> etiqueta en el idioma elegido y en negrita.
function noteText(note: string): string {
  const colon: number = note.indexOf(":", 0);
  if (colon < 0) return note;
  let label: string = note.slice(0, colon);
  if (label == "ayuda") label = uiText("ayuda", "ayuda");
  else if (label == "nota") label = uiText("nota", "nota");
  return paint(label + ":", "1") + note.slice(colon + 1, note.length);
}
// Resumen final: "error: no se pudo compilar por 3 errores".
export function renderSummary(count: number): string {
  const summary: string = count == 1 ? uiText("resumen_uno", "no se pudo compilar por un error") : uiText("resumen_varios", "no se pudo compilar por {n} errores").split("{n}").join(numberToString(count));
  let rendered: string = paint(uiText("error", "error"), "1;31") + paint(": " + summary, "1");
  const label: string = uiText("nota", "nota");
  const template: string = uiText("explicar", "para más detalles: etsc --explain {codigo}");
  let codes: string[] = [];
  for (let k: number = 0; k < explainable.length; k = k + 1) codes.push(explainable[k]);
  for (const code of codes) rendered = rendered + "\n" + paint(label + ":", "1") + " " + template.split("{codigo}").join(code);
  return rendered;
}

// #155 / #451: un diagnóstico para el LSP (JSON). Rango con líneas y caracteres desde 0
// y en unidades UTF-16; ayuda, notas, ubicaciones relacionadas y sugerencias aparte.
function lspPosition(text: string, units: number): string {
  const index: number = byteIndex(text, units);
  let line: number = 0;
  let lineStart: number = 0;
  for (let k: number = 0; k < index && k < text.length; k = k + 1) if (text.charCodeAt(k) == 10) { line = line + 1; lineStart = k + 1; }
  let character: number = 0;
  for (let k: number = lineStart; k < index && k < text.length; k = k + 1) { const c: number = text.charCodeAt(k); if (!continuation(c)) character = character + ((c >= 240) ? 2 : 1); }
  return "{\"line\":" + numberToString(line) + ",\"character\":" + numberToString(character) + "}";
}
function lspRange(file: string, start: number, end: number): string {
  const text: string = sourceText(file);
  const from: number = start < 0 ? 0 : start;
  const to: number = end > from ? end : from;
  return "{\"start\":" + lspPosition(text, from) + ",\"end\":" + lspPosition(text, to) + "}";
}
function jsonText(value: string): string {
  let out: string = "\"";
  for (let k: number = 0; k < value.length; k = k + 1) {
    const c: string = value.charAt(k);
    const code: number = value.charCodeAt(k);
    if (c == "\"") out = out + "\\\"";
    else if (c == "\\") out = out + "\\\\";
    else if (c == "\n") out = out + "\\n";
    else if (c == "\t") out = out + "\\t";
    else if (c == "\r") out = out + "\\r";
    else if (code < 32) out = out + " ";
    else out = out + c;
  }
  return out + "\"";
}
function jsonList(values: string[]): string {
  let parts: string[] = [];
  for (const value of values) parts.push(jsonText(value));
  return "[" + parts.join(",") + "]";
}
export function diagnosticJson(code: string, message: string, file: string, start: number, end: number): string {
  const resolved: ResolvedDiagnostic = resolveStructured(code, message);
  let help: string[] = [];
  let notes: string[] = [];
  for (const note of resolved.notes) {
    if (note.startsWith("ayuda:")) help.push(note.slice(6, note.length).trim());
    else if (note.startsWith("nota:")) notes.push(note.slice(5, note.length).trim());
    else notes.push(note);
  }
  const range: string = lspRange(file, start, end);
  let relatedJson: string[] = [];
  for (const rel of resolved.related) {
    relatedJson.push("{\"file\":" + jsonText(rel.file) + ",\"range\":" + lspRange(rel.file, rel.start, rel.end) + ",\"message\":" + jsonText(rel.message) + "}");
  }
  let suggestionsJson: string[] = [];
  for (const fix of resolved.suggestions) {
    suggestionsJson.push(
      "{\"file\":" + jsonText(fix.file)
      + ",\"range\":" + lspRange(fix.file, fix.start, fix.end)
      + ",\"replacement\":" + jsonText(fix.replacement)
      + ",\"message\":" + jsonText(fix.message) + "}"
    );
  }
  const labelField: string = resolved.primaryLabel != "" ? ",\"primaryLabel\":" + jsonText(resolved.primaryLabel) : "";
  return "{\"code\":" + jsonText(code)
    + ",\"severity\":\"" + (warningCode(code) ? "warning" : "error") + "\""
    + ",\"message\":" + jsonText(resolved.headline)
    + labelField
    + ",\"range\":" + range
    + ",\"help\":" + jsonList(help)
    + ",\"notes\":" + jsonList(notes)
    + ",\"related\":[" + relatedJson.join(",") + "]"
    + ",\"suggestions\":[" + suggestionsJson.join(",") + "]"
    + ",\"explain\":" + jsonText("etsc --explain " + code) + "}";
}
