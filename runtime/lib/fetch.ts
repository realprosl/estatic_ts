// fetch, Headers, Blob, FormData, Request y Response (Web / Node) como librería del runtime:
//
//   import fetch, { Headers, Request, Response, Blob, FormData } from "estatic:fetch";
//   const r = await fetch("https://ejemplo.com/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
//   if (r.isOk()) { const res = r.value(); const data = await res.json<MiTipo>(); }
//
// Sin excepciones: los fallos de red, cancelación o JSON devuelven Result<T, Error>.

@include("runtime/lib/fetch.hpp")
import { Error, BaseError } from "../prelude/error";
import JSON from "./json";
import { AbortSignal } from "./async";
import { bytesToRawString, rawStringToBytes, rawStringToArrayBuffer } from "./encoding";
import { encodeURIComponent } from "./url";

@cpp_native("ets_fetch_lib::request")
function nativeRequest(method: string, url: string, names: string[], values: string[], body: string): Promise<Result<HttpClientResponse, string>>;
@cpp_native("ets_fetch_lib::requestWithToken")
function nativeRequestWithToken(method: string, url: string, names: string[], values: string[], body: string, token: CancellationToken): Promise<Result<HttpClientResponse, string>>;
@cpp_native("ets_fetch_lib::status")
function nativeStatus(response: constRef<HttpClientResponse>): number;
@cpp_native("ets_fetch_lib::body")
function nativeBody(response: constRef<HttpClientResponse>): string;
@cpp_native("ets_fetch_lib::headerNames")
function nativeHeaderNames(response: constRef<HttpClientResponse>): string[];
@cpp_native("ets_fetch_lib::headerValues")
function nativeHeaderValues(response: constRef<HttpClientResponse>): string[];

export class __HeadersState {
  names: string[];
  values: string[];
  constructor(names: string[], values: string[]) {
    this.names = names;
    this.values = values;
  }
}

// Cabeceras HTTP mutables con búsqueda case-insensitive.
export class Headers {
  readonly __state: rc<__HeadersState>;

  constructor() {
    this.__state = new __HeadersState([], []);
  }

  constructor(names: string[], values: string[]) {
    this.__state = new __HeadersState(names, values);
  }

  constructor(init: Record<string, string>) {
    const names: string[] = [];
    const values: string[] = [];
    for (const [k, v] of Object.entries(init)) {
      names.push(k.toLowerCase());
      values.push(v);
    }
    this.__state = new __HeadersState(names, values);
  }

  constructor(init: [string, string][]) {
    const names: string[] = [];
    const values: string[] = [];
    for (const pair of init) {
      names.push(pair[0].toLowerCase());
      values.push(pair[1]);
    }
    this.__state = new __HeadersState(names, values);
  }

  constructor(other: Headers) {
    this.__state = new __HeadersState(other.__state.names.slice(0), other.__state.values.slice(0));
  }

  __find(name: string): number {
    const wanted: string = name.toLowerCase();
    const names: string[] = this.__state.names;
    for (let at: number = 0; at < names.length; at = at + 1) {
      if (names[at].toLowerCase() == wanted) return at;
    }
    return -1;
  }

  get(name: string): string | null {
    const at: number = this.__find(name);
    return at < 0 ? null : this.__state.values[at];
  }

  has(name: string): boolean {
    return this.__find(name) >= 0;
  }

  set(name: string, value: string): void {
    const at: number = this.__find(name);
    if (at >= 0) {
      this.__state.names[at] = name.toLowerCase();
      this.__state.values[at] = value;
    } else {
      this.__state.names.push(name.toLowerCase());
      this.__state.values.push(value);
    }
  }

  append(name: string, value: string): void {
    const at: number = this.__find(name);
    if (at >= 0) {
      this.__state.values[at] = this.__state.values[at] + ", " + value;
    } else {
      this.__state.names.push(name.toLowerCase());
      this.__state.values.push(value);
    }
  }

  delete(name: string): void {
    const at: number = this.__find(name);
    if (at >= 0) {
      this.__state.names.splice(at, 1);
      this.__state.values.splice(at, 1);
    }
  }

  keys(): string[] {
    return this.__state.names.slice(0);
  }

  values(): string[] {
    return this.__state.values.slice(0);
  }

  entries(): [string, string][] {
    const out: [string, string][] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      out.push([this.__state.names[at], this.__state.values[at]]);
    }
    return out;
  }

  [Symbol.iterator](): [string, string][] {
    return this.entries();
  }

  forEach(visit: (value: string, name: string) => void): void {
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      visit(this.__state.values[at], this.__state.names[at]);
    }
  }
}

export interface BlobOptions {
  type?: string;
}

async function resolveString(data: string): Promise<string> { return data; }
async function resolveBytes(data: string): Promise<Uint8Array> { return rawStringToBytes(data); }
async function resolveArrayBuffer(data: string): Promise<ArrayBuffer> { return rawStringToArrayBuffer(data); }

export class Blob {
  readonly __data: string;
  readonly size: number;
  readonly type: string;

  constructor(parts: string[] = [], options?: BlobOptions) {
    this.__data = parts.join("");
    this.size = this.__data.length;
    this.type = options !== undefined && options.type !== undefined ? options.type.toLowerCase() : "";
  }

  text(): Promise<string> {
    return resolveString(this.__data);
  }

  bytes(): Promise<Uint8Array> {
    return resolveBytes(this.__data);
  }

  arrayBuffer(): Promise<ArrayBuffer> {
    return resolveArrayBuffer(this.__data);
  }

  slice(start: number = 0, end?: number, contentType: string = ""): Blob {
    const len: number = this.__data.length;
    let s: number = start < 0 ? len + start : start;
    let e: number = end === undefined ? len : (end < 0 ? len + end : end);
    if (s < 0) s = 0;
    if (s > len) s = len;
    if (e < s) e = s;
    if (e > len) e = len;
    return new Blob([this.__data.slice(s, e)], { type: contentType });
  }
}

export class __FormDataState {
  names: string[] = [];
  values: string[] = [];
  constructor() {}
}

export class FormData {
  readonly __state: rc<__FormDataState>;

  constructor() {
    this.__state = new __FormDataState();
  }

  append(name: string, value: string): void {
    this.__state.names.push(name);
    this.__state.values.push(value);
  }

  set(name: string, value: string): void {
    const first: number = this.__state.names.indexOf(name);
    if (first < 0) {
      this.append(name, value);
      return;
    }
    const nextNames: string[] = [];
    const nextValues: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      if (at == first || this.__state.names[at] != name) {
        nextNames.push(this.__state.names[at]);
        nextValues.push(at == first ? value : this.__state.values[at]);
      }
    }
    this.__state.names = nextNames;
    this.__state.values = nextValues;
  }

  get(name: string): string | null {
    const at: number = this.__state.names.indexOf(name);
    return at < 0 ? null : this.__state.values[at];
  }

  getAll(name: string): string[] {
    const out: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      if (this.__state.names[at] == name) out.push(this.__state.values[at]);
    }
    return out;
  }

  has(name: string): boolean {
    return this.__state.names.includes(name);
  }

  delete(name: string): void {
    const nextNames: string[] = [];
    const nextValues: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      if (this.__state.names[at] != name) {
        nextNames.push(this.__state.names[at]);
        nextValues.push(this.__state.values[at]);
      }
    }
    this.__state.names = nextNames;
    this.__state.values = nextValues;
  }

  keys(): string[] { return this.__state.names.slice(0); }
  values(): string[] { return this.__state.values.slice(0); }

  entries(): [string, string][] {
    const out: [string, string][] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      out.push([this.__state.names[at], this.__state.values[at]]);
    }
    return out;
  }

  [Symbol.iterator](): [string, string][] {
    return this.entries();
  }

  forEach(visit: (value: string, name: string) => void): void {
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      visit(this.__state.values[at], this.__state.names[at]);
    }
  }

  toUrlEncoded(): string {
    const parts: string[] = [];
    for (let at: number = 0; at < this.__state.names.length; at = at + 1) {
      parts.push(encodeURIComponent(this.__state.names[at]) + "=" + encodeURIComponent(this.__state.values[at]));
    }
    return parts.join("&");
  }
}

export interface RequestInit {
  method?: string;
  headers?: Record<string, string>;
  headersList?: Headers;
  body?: string | Uint8Array | FormData;
  signal?: AbortSignal;
}

export interface ResponseInit {
  status?: number;
  statusText?: string;
  headers?: Record<string, string>;
  headersList?: Headers;
}

function defaultStatusText(status: number): string {
  switch (status) {
    case 200: return "OK";
    case 201: return "Created";
    case 202: return "Accepted";
    case 204: return "No Content";
    case 301: return "Moved Permanently";
    case 302: return "Found";
    case 304: return "Not Modified";
    case 307: return "Temporary Redirect";
    case 308: return "Permanent Redirect";
    case 400: return "Bad Request";
    case 401: return "Unauthorized";
    case 403: return "Forbidden";
    case 404: return "Not Found";
    case 405: return "Method Not Allowed";
    case 409: return "Conflict";
    case 429: return "Too Many Requests";
    case 500: return "Internal Server Error";
    case 502: return "Bad Gateway";
    case 503: return "Service Unavailable";
    default: return "";
  }
}

function buildHeaders(given: Record<string, string> | undefined, list: Headers | undefined): Headers {
  if (list !== undefined) return new Headers(list);
  if (given === undefined) return new Headers();
  return new Headers(given);
}

function encodeBody(given: string | Uint8Array | FormData | undefined, headers: Headers): string {
  if (given === undefined) return "";
  if (typeof given == "string") return given;
  if (given instanceof FormData) {
    if (!headers.has("content-type")) headers.set("content-type", "application/x-www-form-urlencoded;charset=UTF-8");
    return given.toUrlEncoded();
  }
  return bytesToRawString(given);
}

async function resolveBlob(data: string, contentType: string): Promise<Blob> {
  return new Blob([data], { type: contentType });
}

async function parseJsonResult<T>(data: string): Promise<Result<T, Error>> {
  return JSON.parse<T>(data);
}

export class Request {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body: string;
  readonly signal: AbortSignal | undefined;

  constructor(url: string, init?: RequestInit) {
    this.url = url;
    this.method = init !== undefined && init.method !== undefined ? init.method.toUpperCase() : "GET";
    const hdrs: Headers = buildHeaders(
      init !== undefined ? init.headers : undefined,
      init !== undefined ? init.headersList : undefined,
    );
    this.body = encodeBody(init !== undefined ? init.body : undefined, hdrs);
    this.headers = hdrs;
    this.signal = init !== undefined ? init.signal : undefined;
  }

  text(): Promise<string> { return resolveString(this.body); }
  bytes(): Promise<Uint8Array> { return resolveBytes(this.body); }
  arrayBuffer(): Promise<ArrayBuffer> { return resolveArrayBuffer(this.body); }

  json<T = JsonValue>(): Promise<Result<T, Error>> {
    return parseJsonResult<T>(this.body);
  }

  clone(): Request {
    return new Request(this.url, { method: this.method, headersList: new Headers(this.headers), body: this.body, signal: this.signal });
  }
}

export class Response {
  readonly status: number;
  readonly statusText: string;
  readonly ok: boolean;
  readonly url: string;
  readonly headers: Headers;
  readonly body: string;

  constructor(body: string = "", init?: ResponseInit) {
    const code: number = init !== undefined && init.status !== undefined ? init.status : 200;
    this.status = code;
    this.statusText = init !== undefined && init.statusText !== undefined ? init.statusText : defaultStatusText(code);
    this.ok = code >= 200 && code <= 299;
    this.url = "";
    this.headers = buildHeaders(
      init !== undefined ? init.headers : undefined,
      init !== undefined ? init.headersList : undefined,
    );
    this.body = body;
  }

  constructor(url: string, status: number, headers: Headers, body: string) {
    this.url = url;
    this.status = status;
    this.statusText = defaultStatusText(status);
    this.ok = status >= 200 && status <= 299;
    this.headers = headers;
    this.body = body;
  }

  text(): Promise<string> { return resolveString(this.body); }
  bytes(): Promise<Uint8Array> { return resolveBytes(this.body); }
  arrayBuffer(): Promise<ArrayBuffer> { return resolveArrayBuffer(this.body); }

  blob(): Promise<Blob> {
    const ct: string | null = this.headers.get("content-type");
    return resolveBlob(this.body, ct !== null ? ct : "");
  }

  json<T = JsonValue>(): Promise<Result<T, Error>> {
    return parseJsonResult<T>(this.body);
  }

  clone(): Response {
    return new Response(this.url, this.status, new Headers(this.headers), this.body);
  }

  static fromJson<T>(data: T, init?: ResponseInit): Response {
    const headers: Headers = buildHeaders(
      init !== undefined ? init.headers : undefined,
      init !== undefined ? init.headersList : undefined,
    );
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    const status: number = init !== undefined && init.status !== undefined ? init.status : 200;
    return new Response("", status, headers, JSON.stringify<T>(data));
  }

  static redirect(url: string, status: number = 302): Response {
    const headers: Headers = new Headers();
    headers.set("location", url);
    return new Response("", status, headers, "");
  }
}

async function executeFetch(req: Request): Promise<Result<Response, Error>> {
  const sig: AbortSignal | undefined = req.signal;
  if (sig !== undefined && sig.aborted) {
    return resultErr<Response, Error>(new BaseError(sig.reason ?? "AbortError: The operation was aborted"));
  }
  const names: string[] = req.headers.__state.names;
  const values: string[] = req.headers.__state.values;
  const rawResult: Result<HttpClientResponse, string> = sig !== undefined
    ? await nativeRequestWithToken(req.method, req.url, names, values, req.body, sig.token())
    : await nativeRequest(req.method, req.url, names, values, req.body);

  if (!rawResult.isOk()) return resultErr<Response, Error>(new BaseError(rawResult.error()));
  const raw: HttpClientResponse = rawResult.value();
  return resultOk<Response, Error>(new Response(
    req.url,
    nativeStatus(raw),
    new Headers(nativeHeaderNames(raw), nativeHeaderValues(raw)),
    nativeBody(raw),
  ));
}

export default async function fetch(input: string, init?: RequestInit): Promise<Result<Response, Error>> {
  return await executeFetch(new Request(input, init));
}

export async function fetchRequest(input: Request, init?: RequestInit): Promise<Result<Response, Error>> {
  if (init === undefined) return await executeFetch(input);
  const merged: Request = new Request(input.url, {
    method: init.method ?? input.method,
    headers: init.headers,
    headersList: init.headers === undefined ? (init.headersList ?? input.headers) : undefined,
    body: init.body ?? input.body,
    signal: init.signal ?? input.signal,
  });
  return await executeFetch(merged);
}
