// URL, URLSearchParams y codificación URI (ECMA-262 / WHATWG) como librería del runtime:
//
//   import { URL, URLSearchParams, encodeURIComponent, decodeURIComponent } from "estatic:url";
//   const r = URL.parse("https://example.com/api?a=1"); // Result<URL, Error>
//   const q = new URLSearchParams({ a: "1", b: "hola mundo" });
//
// Sin excepciones: las operaciones falibles devuelven Result<T, Error>.

@include("runtime/lib/url.hpp")
import { Error, TypeError, URIError } from "../prelude/error";
import { resolve } from "estatic:path";

@cpp_native("ets_url_lib::encodeURI")
function nativeEncodeURI(text: string): string;
@cpp_native("ets_url_lib::decodeURI")
function nativeDecodeURI(text: string): Result<string, string>;
@cpp_native("ets_url_lib::encodeURIComponent")
function nativeEncodeURIComponent(text: string): string;
@cpp_native("ets_url_lib::decodeURIComponent")
function nativeDecodeURIComponent(text: string): Result<string, string>;
@cpp_native("ets_url_lib::percentDecode")
function nativePercentDecode(text: string): string;
@cpp_native("ets_url_lib::percentEncodePath")
function nativePercentEncodePath(path: string): string;
@cpp_native("ets_url_lib::formEncode")
function nativeFormEncode(text: string): string;
@cpp_native("ets_url_lib::formDecode")
function nativeFormDecode(text: string): string;
@cpp_native("ets_url_lib::urlEncode")
function nativeUrlEncode(text: string, extra: string): string;

export function encodeURI(uri: string): string {
  return nativeEncodeURI(uri);
}

export function decodeURI(encodedURI: string): Result<string, Error> {
  const decoded: Result<string, string> = nativeDecodeURI(encodedURI);
  if (decoded.isOk()) return resultOk<string, Error>(decoded.value());
  return resultErr<string, Error>(new URIError(decoded.error()));
}

export function encodeURIComponent(component: string): string {
  return nativeEncodeURIComponent(component);
}

export function decodeURIComponent(encodedComponent: string): Result<string, Error> {
  const decoded: Result<string, string> = nativeDecodeURIComponent(encodedComponent);
  if (decoded.isOk()) return resultOk<string, Error>(decoded.value());
  return resultErr<string, Error>(new URIError(decoded.error()));
}

export class __ParamsState {
  names: string[] = [];
  items: string[] = [];
  changed: boolean = false;
  constructor() {}
}

export class URLSearchParams {
  readonly __state: rc<__ParamsState>;

  constructor(init: string = "") {
    this.__state = new __ParamsState();
    const text: string = init.startsWith("?") ? init.slice(1) : init;
    for (const part of text.split("&")) {
      if (part == "") continue;
      const eq: number = part.indexOf("=");
      this.__state.names.push(nativeFormDecode(eq < 0 ? part : part.slice(0, eq)));
      this.__state.items.push(eq < 0 ? "" : nativeFormDecode(part.slice(eq + 1)));
    }
  }

  constructor(init: Record<string, string>) {
    this.__state = new __ParamsState();
    for (const [name, value] of Object.entries(init)) {
      this.__state.names.push(name);
      this.__state.items.push(value);
    }
  }

  constructor(init: [string, string][]) {
    this.__state = new __ParamsState();
    for (const pair of init) {
      this.__state.names.push(pair[0]);
      this.__state.items.push(pair[1]);
    }
  }

  constructor(init: URLSearchParams) {
    this.__state = new __ParamsState();
    const src: rc<__ParamsState> = init.__state;
    for (let at: number = 0; at < src.names.length; at = at + 1) {
      this.__state.names.push(src.names[at]);
      this.__state.items.push(src.items[at]);
    }
  }

  get size(): number {
    return this.__state.names.length;
  }

  get(name: string): string | null {
    const at: number = this.__state.names.indexOf(name);
    return at < 0 ? null : this.__state.items[at];
  }

  getAll(name: string): string[] {
    const found: string[] = [];
    const names: string[] = this.__state.names;
    const items: string[] = this.__state.items;
    for (let at: number = 0; at < names.length; at = at + 1) {
      if (names[at] == name) found.push(items[at]);
    }
    return found;
  }

  has(name: string, value?: string): boolean {
    const names: string[] = this.__state.names;
    const items: string[] = this.__state.items;
    for (let at: number = 0; at < names.length; at = at + 1) {
      if (names[at] == name && (value === undefined || items[at] == value)) return true;
    }
    return false;
  }

  append(name: string, value: string): void {
    this.__state.names.push(name);
    this.__state.items.push(value);
    this.__state.changed = true;
  }

  delete(name: string, value?: string): void {
    const nextNames: string[] = [];
    const nextItems: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      const matches: boolean = this.__state.names[at] == name && (value === undefined || this.__state.items[at] == value);
      if (!matches) {
        nextNames.push(this.__state.names[at]);
        nextItems.push(this.__state.items[at]);
      }
    }
    this.__state.names = nextNames;
    this.__state.items = nextItems;
    this.__state.changed = true;
  }

  set(name: string, value: string): void {
    const first: number = this.__state.names.indexOf(name);
    if (first < 0) {
      this.append(name, value);
      return;
    }
    const nextNames: string[] = [];
    const nextItems: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      if (at == first || this.__state.names[at] != name) {
        nextNames.push(this.__state.names[at]);
        nextItems.push(at == first ? value : this.__state.items[at]);
      }
    }
    this.__state.names = nextNames;
    this.__state.items = nextItems;
    this.__state.changed = true;
  }

  // Ordenación estable por nombre (insertion sort: O(n) en listas pequeñas o casi ordenadas).
  sort(): void {
    const names: string[] = this.__state.names;
    const items: string[] = this.__state.items;
    for (let i: number = 1; i < names.length; i = i + 1) {
      const keyName: string = names[i];
      const keyItem: string = items[i];
      let j: number = i - 1;
      while (j >= 0 && names[j] > keyName) {
        names[j + 1] = names[j];
        items[j + 1] = items[j];
        j = j - 1;
      }
      names[j + 1] = keyName;
      items[j + 1] = keyItem;
    }
    this.__state.names = names;
    this.__state.items = items;
    this.__state.changed = true;
  }

  keys(): string[] {
    return this.__state.names.slice(0);
  }

  values(): string[] {
    return this.__state.items.slice(0);
  }

  entries(): [string, string][] {
    const all: [string, string][] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      all.push([this.__state.names[at], this.__state.items[at]]);
    }
    return all;
  }

  [Symbol.iterator](): [string, string][] {
    return this.entries();
  }

  forEach(visit: (value: string, name: string) => void): void {
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      visit(this.__state.items[at], this.__state.names[at]);
    }
  }

  toString(): string {
    const parts: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      parts.push(nativeFormEncode(this.__state.names[at]) + "=" + nativeFormEncode(this.__state.items[at]));
    }
    return parts.join("&");
  }
}

function schemeOf(text: string): string {
  const found: number = text.indexOf(":");
  if (found <= 0) return "";
  const word: string = text.slice(0, found).toLowerCase();
  const first: string = word.charAt(0);
  if (first < "a" || first > "z") return "";
  for (let at: number = 1; at < word.length; at = at + 1) {
    const c: string = word.charAt(at);
    const ok: boolean = (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "+" || c == "-" || c == ".";
    if (!ok) return "";
  }
  return word;
}

function defaultPort(scheme: string): string {
  if (scheme == "http" || scheme == "ws") return "80";
  if (scheme == "https" || scheme == "wss") return "443";
  if (scheme == "ftp") return "21";
  return "";
}

function cleanPath(path: string): string {
  const parts: string[] = path.split("/");
  const kept: string[] = [];
  for (let at: number = 1; at < parts.length; at = at + 1) {
    const last: boolean = at == parts.length - 1;
    const part: string = parts[at];
    if (part == "..") {
      if (kept.length > 0) kept.pop();
      if (last) kept.push("");
    } else if (part == ".") {
      if (last) kept.push("");
    } else {
      kept.push(part);
    }
  }
  return "/" + kept.join("/");
}

export class __UrlState {
  protocol: string = "";
  username: string = "";
  password: string = "";
  hostname: string = "";
  port: string = "";
  pathname: string = "";
  hash: string = "";
  query: string = "";
  plain: boolean = false;
  searchParams: URLSearchParams = new URLSearchParams("");
  constructor() {}
}

function isSpecialScheme(scheme: string): boolean {
  return scheme == "http" || scheme == "https" || scheme == "ws" || scheme == "wss" || scheme == "ftp" || scheme == "file";
}

function hasForbiddenHostChar(host: string): boolean {
  for (let k: number = 0; k < host.length; k = k + 1) {
    const code: number = host.charCodeAt(k);
    if (code == 0 || code == 9 || code == 10 || code == 13 || code == 32 ||
        code == 35 || code == 47 || code == 60 || code == 62 || code == 63 ||
        code == 64 || code == 92 || code == 94 || code == 124) {
      return true;
    }
  }
  return false;
}

function parseAuthority(state: rc<__UrlState>, rawText: string, scheme: string): boolean {
  const text: string = isSpecialScheme(scheme) ? rawText.replaceAll("\\", "/") : rawText;
  const slash: number = text.indexOf("/");
  let host: string = slash < 0 ? text : text.slice(0, slash);
  const path: string = slash < 0 ? "" : text.slice(slash);
  const at: number = host.lastIndexOf("@");
  state.username = "";
  state.password = "";
  if (at >= 0) {
    const who: string = host.slice(0, at);
    const colon: number = who.indexOf(":");
    state.username = colon < 0 ? who : who.slice(0, colon);
    state.password = colon < 0 ? "" : who.slice(colon + 1);
    host = host.slice(at + 1);
  }
  const colon: number = host.lastIndexOf(":");
  state.port = "";
  if (colon >= 0 && host.indexOf("]", colon) < 0) {
    state.port = host.slice(colon + 1);
    host = host.slice(0, colon);
    let portVal: number = 0;
    for (let k: number = 0; k < state.port.length; k = k + 1) {
      const c: string = state.port.charAt(k);
      if (c < "0" || c > "9") return false;
      portVal = portVal * 10 + (state.port.charCodeAt(k) - 48);
      if (portVal > 65535) return false;
    }
  }
  if (state.port == defaultPort(scheme)) state.port = "";
  if ((host == "" && scheme != "file") || hasForbiddenHostChar(host)) return false;
  state.hostname = host.toLowerCase();
  state.pathname = path == ""
    ? (defaultPort(scheme) == "" && scheme != "file" ? "" : "/")
    : cleanPath(nativeUrlEncode(path, "\"<>`{}"));
  return true;
}

function parseUrlState(input: string, base: string): Result<rc<__UrlState>, Error> {
  const state: rc<__UrlState> = new __UrlState();
  let text: string = input.trim();
  const mark: number = text.indexOf("#");
  if (mark >= 0) {
    const tail: string = text.slice(mark + 1);
    state.hash = tail == "" ? "" : "#" + nativeUrlEncode(tail, "\"<>`");
    text = text.slice(0, mark);
  }
  const ask: number = text.indexOf("?");
  let asked: boolean = false;
  if (ask >= 0) {
    asked = true;
    const tail: string = text.slice(ask + 1);
    state.query = tail == "" ? "" : "?" + nativeUrlEncode(tail, "\"<>#'");
    text = text.slice(0, ask);
  }
  const scheme: string = schemeOf(text);
  if (scheme == "") {
    if (base == "") return resultErr<rc<__UrlState>, Error>(new TypeError("Invalid URL"));
    const baseParsed: Result<rc<__UrlState>, Error> = parseUrlState(base, "");
    if (!baseParsed.isOk()) return resultErr<rc<__UrlState>, Error>(baseParsed.error());
    const from: rc<__UrlState> = baseParsed.value();
    state.protocol = from.protocol;
    state.username = from.username;
    state.password = from.password;
    state.hostname = from.hostname;
    state.port = from.port;
    if (text.startsWith("//")) {
      if (!parseAuthority(state, text.slice(2), from.protocol.slice(0, from.protocol.length - 1))) {
        return resultErr<rc<__UrlState>, Error>(new TypeError("Invalid URL"));
      }
    } else if (text == "") {
      state.pathname = from.pathname;
      if (!asked) state.query = from.query;
    } else {
      const joined: string = text.startsWith("/")
        ? text
        : from.pathname.slice(0, from.pathname.lastIndexOf("/") + 1) + text;
      state.pathname = cleanPath(nativeUrlEncode(joined, "\"<>`{}"));
    }
  } else {
    state.protocol = scheme + ":";
    const rest: string = text.slice(scheme.length + 1);
    if (rest.startsWith("//")) {
      if (!parseAuthority(state, rest.slice(2), scheme)) {
        return resultErr<rc<__UrlState>, Error>(new TypeError("Invalid URL"));
      }
    } else if (defaultPort(scheme) != "") {
      let from: number = 0;
      while (from < rest.length && rest.charAt(from) == "/") from = from + 1;
      if (!parseAuthority(state, rest.slice(from), scheme)) {
        return resultErr<rc<__UrlState>, Error>(new TypeError("Invalid URL"));
      }
    } else {
      state.plain = true;
      state.pathname = nativeUrlEncode(rest, "");
    }
  }
  state.searchParams = new URLSearchParams(state.query);
  return resultOk<rc<__UrlState>, Error>(state);
}

export class URL {
  readonly __state: rc<__UrlState>;

  constructor(state: rc<__UrlState>) {
    this.__state = state;
  }

  static parse(input: string, base: string = ""): Result<URL, Error> {
    const parsed: Result<rc<__UrlState>, Error> = parseUrlState(input, base);
    if (!parsed.isOk()) return resultErr<URL, Error>(parsed.error());
    return resultOk<URL, Error>(new URL(parsed.value()));
  }

  static canParse(input: string, base: string = ""): boolean {
    return parseUrlState(input, base).isOk();
  }

  get protocol(): string { return this.__state.protocol; }
  set protocol(value: string) { this.__state.protocol = value.endsWith(":") ? value.toLowerCase() : value.toLowerCase() + ":"; }
  get username(): string { return this.__state.username; }
  set username(value: string) { this.__state.username = value; }
  get password(): string { return this.__state.password; }
  set password(value: string) { this.__state.password = value; }
  get hostname(): string { return this.__state.hostname; }
  set hostname(value: string) { this.__state.hostname = value.toLowerCase(); }
  get port(): string { return this.__state.port; }
  set port(value: string) { this.__state.port = value; }
  get pathname(): string { return this.__state.pathname; }
  set pathname(value: string) { this.__state.pathname = value; }
  get hash(): string { return this.__state.hash; }
  set hash(value: string) { this.__state.hash = value == "" ? "" : (value.startsWith("#") ? value : "#" + value); }
  get searchParams(): URLSearchParams { return this.__state.searchParams; }

  get host(): string {
    return this.__state.port == "" ? this.__state.hostname : this.__state.hostname + ":" + this.__state.port;
  }

  get origin(): string {
    const scheme: string = this.__state.protocol.slice(0, this.__state.protocol.length - 1);
    return defaultPort(scheme) == "" ? "null" : this.__state.protocol + "//" + this.host;
  }

  get search(): string {
    if (!this.__state.searchParams.__state.changed) return this.__state.query;
    const text: string = this.__state.searchParams.toString();
    return text == "" ? "" : "?" + text;
  }

  set search(value: string) {
    this.__state.query = value == "" ? "" : (value.startsWith("?") ? value : "?" + value);
    this.__state.searchParams = new URLSearchParams(this.__state.query);
  }

  get href(): string {
    const who: string = this.__state.username == "" && this.__state.password == ""
      ? ""
      : this.__state.username + (this.__state.password == "" ? "" : ":" + this.__state.password) + "@";
    return this.__state.protocol + (this.__state.plain ? "" : "//" + who + this.host) + this.__state.pathname + this.search + this.__state.hash;
  }

  toString(): string { return this.href; }
  toJSON(): string { return this.href; }
}

export function fileURLToPath(url: string): Result<string, Error> {
  if (!url.startsWith("file:")) {
    return resultErr<string, Error>(new TypeError(url.includes(":") ? "The URL must be of scheme file" : "Invalid URL"));
  }
  let path: string = url.slice(5);
  if (path.startsWith("//")) {
    path = path.slice(2);
    const slash: number = path.indexOf("/");
    const host: string = slash < 0 ? path : path.slice(0, slash);
    if (host != "" && host != "localhost") {
      return resultErr<string, Error>(new TypeError("File URL host must be \"localhost\" or empty on linux"));
    }
    path = slash < 0 ? "/" : path.slice(slash);
  }
  const query: number = path.indexOf("?");
  if (query >= 0) path = path.slice(0, query);
  const hash: number = path.indexOf("#");
  if (hash >= 0) path = path.slice(0, hash);
  if (path.includes("%2f") || path.includes("%2F")) {
    return resultErr<string, Error>(new TypeError("File URL path must not include encoded / characters"));
  }
  if (path.includes("%00")) {
    return resultErr<string, Error>(new TypeError("File URL path must not include encoded null bytes"));
  }
  return resultOk<string, Error>(nativePercentDecode(path));
}

export function pathToFileURL(path: string): URL {
  const whole: string = resolve(path);
  const encoded: string = nativePercentEncodePath(path.endsWith("/") && whole != "/" ? whole + "/" : whole);
  const state: rc<__UrlState> = new __UrlState();
  state.protocol = "file:";
  state.pathname = encoded;
  return new URL(state);
}
