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
 const text=catalogText(code,"explicacion");
 if(text!=""){
  const title=catalogText(code,"mensaje");
  const header=paint(code+": "+title,"1;36");
  const sep=paint(repeat("─",code.length+title.length+2),"2;34");
  const lines=text.split("\n");
  let formatted:string[]=[];
  for(const ln of lines){
   if(ln.startsWith("  "))formatted.push(paint(ln,"32"));
   else formatted.push(ln);
  }
  return header+"\n"+sep+"\n\n"+formatted.join("\n");
 }
 return uiText("sin_explicacion","No hay explicación para '{codigo}'.").split("{codigo}").join(code);
}
class RelatedSpan {
  file: string; start: number; end: number; message: string;
  constructor(file: string, start: number, end: number, message: string) {
    this.file = file; this.start = start; this.end = end; this.message = message;
  }
}

export class FixSuggestion {
  file: string; start: number; end: number; replacement: string; message: string; safe: boolean;
  constructor(file: string, start: number, end: number, replacement: string, message: string, safe: boolean = true) {
    this.file = file; this.start = start; this.end = end; this.replacement = replacement; this.message = message; this.safe = safe;
  }
}

class ResolvedDiagnostic {
  headline: string;
  primaryLabel: string;
  notes: string[];
  related: RelatedSpan[];
  suggestions: FixSuggestion[];
  expectedType: string;
  actualType: string;
  constructor(headline: string, primaryLabel: string, notes: string[], related: RelatedSpan[], suggestions: FixSuggestion[], expectedType: string = "", actualType: string = "") {
    this.headline = headline;
    this.primaryLabel = primaryLabel;
    this.notes = notes;
    this.related = related;
    this.suggestions = suggestions;
    this.expectedType = expectedType;
    this.actualType = actualType;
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

function parseSuggestionValue(raw: string, safe: boolean = true): FixSuggestion {
  const c1: number = raw.indexOf(":", 0);
  if (c1 < 0) return new FixSuggestion("", -1, -1, "", "", safe);
  const c2: number = raw.indexOf(":", c1 + 1);
  if (c2 < 0) return new FixSuggestion("", -1, -1, "", "", safe);
  const c3: number = raw.indexOf(":", c2 + 1);
  if (c3 < 0) return new FixSuggestion("", -1, -1, "", "", safe);
  const start: number = parseDecimal(raw.slice(0, c1));
  const end: number = parseDecimal(raw.slice(c1 + 1, c2));
  const fileLen: number = parseDecimal(raw.slice(c2 + 1, c3));
  const afterFile: number = c3 + 1 + fileLen;
  if (fileLen < 0 || afterFile > raw.length) return new FixSuggestion("", -1, -1, "", "", safe);
  const file: string = raw.slice(c3 + 1, afterFile);
  const c4: number = raw.indexOf(":", afterFile);
  if (c4 < 0) return new FixSuggestion("", -1, -1, "", "", safe);
  const repLen: number = parseDecimal(raw.slice(afterFile, c4));
  const afterRep: number = c4 + 1 + repLen;
  if (repLen < 0 || afterRep > raw.length) return new FixSuggestion("", -1, -1, "", "", safe);
  const replacement: string = raw.slice(c4 + 1, afterRep).split("\\n").join("\n");
  const message: string = raw.slice(afterRep, raw.length);
  return new FixSuggestion(file, start, end, replacement, message, safe);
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
  let expectedType: string = "";
  let actualType: string = "";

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
      } else if (name == "_sugerencia" || name == "_sugerencia_dudosa") {
        const parsedFix: FixSuggestion = parseSuggestionValue(value, name == "_sugerencia");
        if (parsedFix.file != "" && parsedFix.start >= 0) suggestions.push(parsedFix);
      } else {
        if (name == "esperado") expectedType = value;
        if (name == "encontrado") actualType = value;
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
  return new ResolvedDiagnostic(headline, primaryLabel, notes, related, suggestions, expectedType, actualType);
}

export function extractFixSuggestions(code: string, message: string): FixSuggestion[] {
  return resolveStructured(code, message).suggestions;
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

// Diff estructural y por prefijo/sufijo común para tipos incompatibles (E3001/E3008).
function splitTopLevelProps(body: string): string[] {
  let parts: string[] = [];
  let depth: number = 0;
  let start: number = 0;
  for (let k: number = 0; k < body.length; k = k + 1) {
    const c: string = body.charAt(k);
    if (c == "{" || c == "<" || c == "(" || c == "[") depth = depth + 1;
    else if (c == "}" || c == ">" || c == ")" || c == "]") depth = depth - 1;
    else if ((c == ";" || c == ",") && depth == 0) {
      const seg: string = body.slice(start, k).trim();
      if (seg != "") parts.push(seg);
      start = k + 1;
    }
  }
  const tail: string = body.slice(start, body.length).trim();
  if (tail != "") parts.push(tail);
  return parts;
}

function renderTypeDiff(expected: string, actual: string, gutter: string): string {
  if (expected == "" || actual == "" || expected == actual) return "";
  // Solo mostrar diff visual cuando aporta información (tipos compuestos, genéricos, funciones o largos).
  const rich: boolean = expected.indexOf("<", 0) >= 0 || actual.indexOf("<", 0) >= 0
    || expected.indexOf("{", 0) >= 0 || actual.indexOf("{", 0) >= 0
    || expected.indexOf("=>", 0) >= 0 || actual.indexOf("=>", 0) >= 0
    || expected.indexOf("|", 0) >= 0 || actual.indexOf("|", 0) >= 0
    || expected.length > 14 || actual.length > 14;
  if (!rich) return "";

  let prefix: number = 0;
  const minLen: number = expected.length < actual.length ? expected.length : actual.length;
  while (prefix < minLen && expected.charCodeAt(prefix) == actual.charCodeAt(prefix)) prefix = prefix + 1;
  let suffix: number = 0;
  while (suffix < minLen - prefix && expected.charCodeAt(expected.length - 1 - suffix) == actual.charCodeAt(actual.length - 1 - suffix)) suffix = suffix + 1;

  const expShow: string = expected.slice(0, prefix)
    + paint(expected.slice(prefix, expected.length - suffix), "1;32")
    + expected.slice(expected.length - suffix, expected.length);
  const actShow: string = actual.slice(0, prefix)
    + paint(actual.slice(prefix, actual.length - suffix), "1;31")
    + actual.slice(actual.length - suffix, actual.length);

  let out: string = "\n" + gutter + " " + paint("=", "1;34") + " " + paint(uiText("nota", "nota") + ":", "1") + " diferencia de tipos:"
    + "\n" + gutter + "     esperado:   " + expShow
    + "\n" + gutter + "     encontrado: " + actShow;

  // Si ambos son tipos objeto estructurales `{ ... }`, señalar exactamente qué campo difiere o falta.
  const eTrim: string = expected.trim();
  const aTrim: string = actual.trim();
  if (eTrim.startsWith("{") && eTrim.endsWith("}") && aTrim.startsWith("{") && aTrim.endsWith("}")) {
    const eProps: string[] = splitTopLevelProps(eTrim.slice(1, eTrim.length - 1));
    const aProps: string[] = splitTopLevelProps(aTrim.slice(1, aTrim.length - 1));
    let aNames: string[] = [];
    let aTypes: string[] = [];
    for (const p of aProps) {
      const col: number = p.indexOf(":", 0);
      if (col > 0) { aNames.push(p.slice(0, col).trim()); aTypes.push(p.slice(col + 1, p.length).trim()); }
    }
    for (const p of eProps) {
      const col: number = p.indexOf(":", 0);
      if (col <= 0) continue;
      const k: string = p.slice(0, col).trim();
      const et: string = p.slice(col + 1, p.length).trim();
      let found: number = -1;
      for (let i: number = 0; i < aNames.length; i = i + 1) if (aNames[i] == k) { found = i; break; }
      if (found < 0) {
        out = out + "\n" + gutter + "     " + paint("→", "1;33") + " falta el campo '" + k + ": " + paint(et, "1;32") + "'";
      } else if (aTypes[found] != et) {
        out = out + "\n" + gutter + "     " + paint("→", "1;33") + " campo '" + k + "': esperado " + paint(et, "1;32") + ", encontrado " + paint(aTypes[found], "1;31");
      }
    }
  }
  return out;
}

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
  const lineLabel: string = numberToString(info.line);
  const numPad: string = repeat(" ", gutterWidth - lineLabel.length);
  const pad: string = indentBefore(text, info.lineStart, sStart);

  // Inserción de nueva línea completa (ej. auto-import al inicio del fichero).
  if (fix.start == fix.end && fix.replacement.indexOf("\n", 0) >= 0) {
    const inserted: string = fix.replacement.split("\n")[0];
    out = out + "\n" + gutter + " " + paint("|", "1;34");
    out = out + "\n" + paint(numPad + lineLabel + " +", "1;32") + " " + paint(inserted, "32");
    return out;
  }

  const patched: string = text.slice(info.lineStart, sStart) + fix.replacement + text.slice(sEnd, info.lineEnd);
  const repWidth: number = fix.replacement.length > 0 ? spanWidth(fix.replacement, 0, fix.replacement.length) : 0;

  out = out + "\n" + gutter + " " + paint("|", "1;34");
  // Reemplazo o borrado: muestra diff real (- roja / + verde).
  if (sEnd > sStart) {
    const delWidth: number = spanWidth(text, sStart, sEnd);
    out = out + "\n" + paint(numPad + lineLabel + " -", "1;31") + " " + text.slice(info.lineStart, info.lineEnd);
    out = out + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("-", delWidth), "1;31");
    out = out + "\n" + paint(numPad + lineLabel + " +", "1;32") + " " + patched;
    if (repWidth > 0) {
      out = out + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("+", repWidth), "1;32");
    }
    return out;
  }
  // Inserción pura en línea (ej. `await `).
  out = out + "\n" + paint(numPad + lineLabel + " |", "1;34") + " " + patched;
  out = out + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("+", repWidth < 1 ? 1 : repWidth), "1;32");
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
  const isMultiline: boolean = end > primary.lineEnd + 1;
  const endInfo: LineSpan = isMultiline ? lineSpanAt(text, end > text.length ? text.length : end) : primary;
  let stop: number = (end > start) ? end : start + 1;
  if (stop > primary.lineEnd) stop = primary.lineEnd;
  const pad: string = indentBefore(text, primary.lineStart, start);
  const width: number = spanWidth(text, start, stop);

  // Calcula el ancho máximo de línea (principal + contexto + multilínea + secundarias + sugerencias).
  let gutterWidth: number = numberToString(endInfo.line + 1).length;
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
  // Línea de contexto inmediatamente anterior (si no está vacía ni ya impresa).
  if (primary.line > 1 && lastRenderedLine != primary.line - 1) {
    const prevEnd: number = primary.lineStart - 1;
    let prevStart: number = prevEnd;
    while (prevStart > 0 && text.charCodeAt(prevStart - 1) != 10) prevStart = prevStart - 1;
    const prevText: string = text.slice(prevStart, prevEnd);
    if (prevText.trim() != "") {
      if (lastRenderedLine > 0 && primary.line - 1 > lastRenderedLine + 1) rendered = rendered + "\n" + paint("...", "1;34");
      const pLbl: string = numberToString(primary.line - 1);
      const pPad: string = repeat(" ", gutterWidth - pLbl.length);
      rendered = rendered + "\n" + paint(pPad + pLbl + " |", "2;34") + " " + paint(prevText, "2");
      lastRenderedLine = primary.line - 1;
    } else if (lastRenderedLine > 0 && primary.line > lastRenderedLine + 1) {
      rendered = rendered + "\n" + paint("...", "1;34");
    }
  } else if (lastRenderedLine > 0 && primary.line > lastRenderedLine + 1) {
    rendered = rendered + "\n" + paint("...", "1;34");
  }

  const primarySuffix: string = resolved.primaryLabel != "" ? " " + paint(resolved.primaryLabel, tone) : "";
  if (isMultiline && endInfo.line > primary.line && endInfo.line - primary.line <= 6) {
    rendered = rendered + "\n" + paint(numPad + lineLabel + " |", "1;34") + "   " + text.slice(primary.lineStart, primary.lineEnd);
    rendered = rendered + "\n" + gutter + " " + paint("|", "1;34") + " " + paint("╭", tone) + paint(repeat("─", pad.length + 1), tone) + paint("^", tone);
    let curLineStart: number = primary.lineEnd + 1;
    for (let ln: number = primary.line + 1; ln <= endInfo.line && curLineStart <= text.length; ln = ln + 1) {
      let curLineEnd: number = curLineStart;
      while (curLineEnd < text.length && text.charCodeAt(curLineEnd) != 10) curLineEnd = curLineEnd + 1;
      const curLbl: string = numberToString(ln);
      const curPad: string = repeat(" ", gutterWidth - curLbl.length);
      rendered = rendered + "\n" + paint(curPad + curLbl + " |", "1;34") + " " + paint("│", tone) + " " + text.slice(curLineStart, curLineEnd);
      if (ln == endInfo.line) {
        const endCol: number = end > curLineStart ? spanWidth(text, curLineStart, end > curLineEnd ? curLineEnd : end) : 1;
        rendered = rendered + "\n" + gutter + " " + paint("|", "1;34") + " " + paint("╰" + repeat("─", endCol) + "^", tone) + primarySuffix;
      }
      curLineStart = curLineEnd + 1;
    }
  } else {
    rendered = rendered + "\n" + paint(numPad + lineLabel + " |", "1;34") + " " + text.slice(primary.lineStart, primary.lineEnd);
    rendered = rendered + "\n" + gutter + " " + paint("|", "1;34") + " " + pad + paint(repeat("^", width), tone) + primarySuffix;
  }

  // Ubicaciones secundarias en la misma línea.
  for (const rel of sameLineRelated) {
    rendered = rendered + renderRelatedLine(text, rel, gutterWidth, false);
  }

  // Línea de contexto posterior (si no es multilínea y no hay relacionada en la línea siguiente).
  lastRenderedLine = endInfo.line;
  const hasNextRelated: boolean = afterSameFile.length > 0 && lineSpanAt(text, byteIndex(text, afterSameFile[0].start)).line == lastRenderedLine + 1;
  if (!isMultiline && !hasNextRelated && primary.lineEnd + 1 < text.length) {
    const nextStart: number = primary.lineEnd + 1;
    let nextEnd: number = nextStart;
    while (nextEnd < text.length && text.charCodeAt(nextEnd) != 10) nextEnd = nextEnd + 1;
    const nextText: string = text.slice(nextStart, nextEnd);
    if (nextText.trim() != "") {
      const nLbl: string = numberToString(primary.line + 1);
      const nPad: string = repeat(" ", gutterWidth - nLbl.length);
      rendered = rendered + "\n" + paint(nPad + nLbl + " |", "2;34") + " " + paint(nextText, "2");
      lastRenderedLine = primary.line + 1;
    }
  }

  // Ubicaciones secundarias en líneas posteriores del mismo fichero.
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

  const typeDiffBlock: string = renderTypeDiff(resolved.expectedType, resolved.actualType, gutter);
  if (notes.length > 0 || resolved.suggestions.length > 0 || typeDiffBlock != "") {
    rendered = rendered + "\n" + gutter + " " + paint("|", "1;34");
    if (typeDiffBlock != "") rendered = rendered + typeDiffBlock;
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
export function renderSummary(count: number, hidden: number = 0, fixable: number = 0, entryFile: string = ""): string {
  const summary: string = count == 1 ? uiText("resumen_uno", "no se pudo compilar por un error") : uiText("resumen_varios", "no se pudo compilar por {n} errores").split("{n}").join(numberToString(count));
  let rendered: string = paint(uiText("error", "error"), "1;31") + paint(": " + summary, "1");
  const label: string = uiText("nota", "nota");
  const helpLabel: string = uiText("ayuda", "ayuda");
  if (hidden > 0) {
    rendered = rendered + "\n" + paint(label + ":", "1") + " " + numberToString(hidden) + " errores adicionales ocultos (usa --max-errors 0 para ver todos)";
  }
  if (fixable > 0) {
    const cmd: string = entryFile != "" ? "etsc --fix " + displayPath(entryFile) : "etsc --fix";
    rendered = rendered + "\n" + paint(helpLabel + ":", "1;32") + " " + numberToString(fixable) + (fixable == 1 ? " error tiene arreglo automático" : " errores tienen arreglo automático") + "; ejecuta '" + cmd + "' para aplicarlo";
  }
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
