// node:url con --node-imports y --exceptions: entre rutas y file://…
@include("runtime/lib/node/url.hpp")
import { NodeError } from "./error";
import { resolve } from "estatic:path";
@cpp_native("ets_node::percentDecode") function nativeDecode(text: string): string;
@cpp_native("ets_node::percentEncodePath") function nativeEncode(path: string): string;

@cpp_native("ets_node::formEncode") function formEncode(text: string): string;
@cpp_native("ets_node::formDecode") function formDecode(text: string): string;
@cpp_native("ets_node::urlEncode") function urlEncode(text: string, extra: string): string;

export class FileUrl {
  readonly href: string; readonly pathname: string; readonly protocol: string;
  constructor(pathname: string) { this.pathname = pathname; this.protocol = "file:"; this.href = "file://" + pathname; }
  toString(): string { return this.href; }
}
function invalid(code: string, message: string): NodeError { const error: NodeError = new NodeError(message); error.name = "TypeError"; error.code = code; return error; }

export function fileURLToPath(url: string): string {
  if (!url.startsWith("file:")) throw invalid(url.includes(":") ? "ERR_INVALID_URL_SCHEME" : "ERR_INVALID_URL", url.includes(":") ? "The URL must be of scheme file" : "Invalid URL");
  let path: string = url.slice(5); if (path.startsWith("//")) { path = path.slice(2); const slash: number = path.indexOf("/"); const host: string = slash < 0 ? path : path.slice(0, slash); if (host != "" && host != "localhost") throw invalid("ERR_INVALID_FILE_URL_HOST", "File URL host must be \"localhost\" or empty on linux"); path = slash < 0 ? "/" : path.slice(slash); }
  const query: number = path.indexOf("?"); if (query >= 0) path = path.slice(0, query); const hash: number = path.indexOf("#"); if (hash >= 0) path = path.slice(0, hash);
  if (path.includes("%2f") || path.includes("%2F")) throw invalid("ERR_INVALID_FILE_URL_PATH", "File URL path must not include encoded / characters");
  return nativeDecode(path);
}
export function fileURLToPath(url: FileUrl): string { return fileURLToPath(url.href); }
export function pathToFileURL(path: string): FileUrl { const whole: string = resolve(path); return new FileUrl(nativeEncode(path.endsWith("/") && whole != "/" ? whole + "/" : whole)); }

export class URLSearchParams {
  names: string[]; items: string[]; changed: boolean;
  constructor(init: string | Record<string, string> = "") {
    this.names = []; this.items = []; this.changed = false;
    if (typeof init == "string") {
      const text: string = init.startsWith("?") ? init.slice(1) : init;
      for (const part of text.split("&")) if (part != "") { const equal: number = part.indexOf("="); this.names.push(formDecode(equal < 0 ? part : part.slice(0, equal))); this.items.push(equal < 0 ? "" : formDecode(part.slice(equal + 1))); }
    } else for (const [name, value] of init) { this.names.push(name); this.items.push(value); }
  }
  get size(): number { return this.names.length; }
  get(name: string): string | null { const at: number = this.names.indexOf(name); return at < 0 ? null : this.items[at]; }
  getAll(name: string): string[] { const found: string[] = []; for (let at: number = 0; at < this.names.length; at = at + 1) if (this.names[at] == name) found.push(this.items[at]); return found; }
  has(name: string): boolean { return this.names.includes(name); }
  append(name: string, value: string): void { this.names.push(name); this.items.push(value); this.changed = true; }
  delete(name: string): void {
    const names: string[] = []; const items: string[] = []; for (let at: number = 0; at < this.names.length; at = at + 1) if (this.names[at] != name) { names.push(this.names[at]); items.push(this.items[at]); }
    this.names = names; this.items = items; this.changed = true;
  }
  set(name: string, value: string): void {
    const at: number = this.names.indexOf(name); if (at < 0) { this.append(name, value); return; }
    const names: string[] = []; const items: string[] = [];
    for (let k: number = 0; k < this.names.length; k = k + 1) if (k == at || this.names[k] != name) { names.push(this.names[k]); items.push(k == at ? value : this.items[k]); }
    this.names = names; this.items = items; this.changed = true;
  }
  keys(): string[] { return this.names.slice(0); }
  values(): string[] { return this.items.slice(0); }
  entries(): [string, string][] { const all: [string, string][] = []; for (let at: number = 0; at < this.names.length; at = at + 1) all.push([this.names[at], this.items[at]]); return all; }
  [Symbol.iterator](): [string, string][] { return this.entries(); }
  forEach(visit: (value: string, name: string) => void): void { for (let at: number = 0; at < this.names.length; at = at + 1) visit(this.items[at], this.names[at]); }
  toString(): string { const parts: string[] = []; for (let at: number = 0; at < this.names.length; at = at + 1) parts.push(formEncode(this.names[at]) + "=" + formEncode(this.items[at])); return parts.join("&"); }
}
function badUrl(input: string): NodeError { const error: NodeError = invalid("ERR_INVALID_URL", "Invalid URL"); return error; }
function schemeOf(text: string): string { const found: number = text.indexOf(":"); if (found <= 0) return ""; const word: string = text.slice(0, found).toLowerCase(); for (let at: number = 0; at < word.length; at = at + 1) if (!"abcdefghijklmnopqrstuvwxyz0123456789+-.".includes(word.charAt(at))) return ""; return word.charAt(0) >= "a" && word.charAt(0) <= "z" ? word : ""; }
function defaultPort(scheme: string): string { return scheme == "http" || scheme == "ws" ? "80" : scheme == "https" || scheme == "wss" ? "443" : scheme == "ftp" ? "21" : ""; }
// La ruta sin . ni ..
function cleanPath(path: string): string {
  const parts: string[] = path.split("/"); const kept: string[] = [];
  for (let at: number = 1; at < parts.length; at = at + 1) {
    const last: boolean = at == parts.length - 1; const part: string = parts[at];
    if (part == "..") { if (kept.length > 0) kept.pop(); if (last) kept.push(""); } else if (part == ".") { if (last) kept.push(""); } else kept.push(part);
  }
  return "/" + kept.join("/");
}
export class URL {
  protocol: string; username: string; password: string; hostname: string; port: string; pathname: string; hash: string; query: string; searchParams: URLSearchParams; plain: boolean;
  constructor(input: string, base: string = "") {
    this.protocol = ""; this.username = ""; this.password = ""; this.hostname = ""; this.port = ""; this.pathname = ""; this.hash = ""; this.query = ""; this.plain = false; this.searchParams = new URLSearchParams("");
    let text: string = input.trim(); const mark: number = text.indexOf("#"); if (mark >= 0) { const tail: string = text.slice(mark + 1); this.hash = tail == "" ? "" : "#" + urlEncode(tail, "\"<>`"); text = text.slice(0, mark); }
    const ask: number = text.indexOf("?"); let asked: boolean = false; if (ask >= 0) { asked = true; const tail: string = text.slice(ask + 1); this.query = tail == "" ? "" : "?" + urlEncode(tail, "\"<>#'"); text = text.slice(0, ask); }
    const scheme: string = schemeOf(text);
    if (scheme == "") {
      if (base == "") throw badUrl(input);
      const from: URL = new URL(base); this.protocol = from.protocol; this.username = from.username; this.password = from.password; this.hostname = from.hostname; this.port = from.port;
      if (text.startsWith("//")) this.authority(text.slice(2), from.protocol.slice(0, from.protocol.length - 1), input);
      else if (text == "") { this.pathname = from.pathname; if (!asked) this.query = from.query; }
      else this.pathname = cleanPath(urlEncode(text.startsWith("/") ? text : from.pathname.slice(0, from.pathname.lastIndexOf("/") + 1) + text, "\"<>`{}"));
    } else {
      this.protocol = scheme + ":"; const rest: string = text.slice(scheme.length + 1);
      if (rest.startsWith("//")) this.authority(rest.slice(2), scheme, input);
      else if (defaultPort(scheme) != "") { let from: number = 0; while (rest.charAt(from) == "/") from = from + 1; this.authority(rest.slice(from), scheme, input); }
      else { this.plain = true; this.pathname = urlEncode(rest, ""); }
    }
    this.searchParams = new URLSearchParams(this.query);
  }
  authority(text: string, scheme: string, input: string): void {
    const slash: number = text.indexOf("/"); let host: string = slash < 0 ? text : text.slice(0, slash); const path: string = slash < 0 ? "" : text.slice(slash);
    const at: number = host.lastIndexOf("@"); this.username = ""; this.password = "";
    if (at >= 0) { const who: string = host.slice(0, at); const colon: number = who.indexOf(":"); this.username = colon < 0 ? who : who.slice(0, colon); this.password = colon < 0 ? "" : who.slice(colon + 1); host = host.slice(at + 1); }
    const colon: number = host.lastIndexOf(":"); this.port = "";
    if (colon >= 0 && host.indexOf("]", colon) < 0) { this.port = host.slice(colon + 1); host = host.slice(0, colon); for (let k: number = 0; k < this.port.length; k = k + 1) if (!"0123456789".includes(this.port.charAt(k))) throw badUrl(input); }
    if (this.port == defaultPort(scheme)) this.port = "";
    if ((host == "" && scheme != "file") || host.includes(" ")) throw badUrl(input);
    this.hostname = host.toLowerCase(); this.pathname = path == "" ? (defaultPort(scheme) == "" && scheme != "file" ? "" : "/") : cleanPath(urlEncode(path, "\"<>`{}"));
  }
  get host(): string { return this.port == "" ? this.hostname : this.hostname + ":" + this.port; }
  get origin(): string { return defaultPort(this.protocol.slice(0, this.protocol.length - 1)) == "" ? "null" : this.protocol + "//" + this.host; }
  get search(): string { if (!this.searchParams.changed) return this.query; const text: string = this.searchParams.toString(); return text == "" ? "" : "?" + text; }
  get href(): string {
    const who: string = this.username == "" && this.password == "" ? "" : this.username + (this.password == "" ? "" : ":" + this.password) + "@";
    return this.protocol + (this.plain ? "" : "//" + who + this.host) + this.pathname + this.search + this.hash;
  }
  toString(): string { return this.href; }
  toJSON(): string { return this.href; }
}
