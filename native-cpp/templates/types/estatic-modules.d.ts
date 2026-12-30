// ─── Librerías del runtime (`estatic:*`) ────────────────────────────────
//
// Cada módulo es una librería del runtime y se importa por su nombre:
//
//   import Math from "estatic:math";
//   import { readFile } from "estatic:fs";
//
// Los bloques siguientes están GENERADOS por
// `scripts/generate-estatic-modules-dts.ts` a partir de `runtime/lib/`:
// si cambia una librería, se regenera (`npm run generate:estatic-dts`) y
// `test/unit/estatic-modules-dts.test.ts` falla si el `.d.ts` está viejo.

declare module "estatic:async" {
  export function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T>;
  export function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T>;
  export class __AbortListener {
  id: number;
  fn: ();
  constructor(id: number, fn: () => void);
  }
  export class __AbortState {
  aborted: boolean;
  reason: string;
  source: CancellationSource;
  listeners: __AbortListener[];
  nextId: number;
  timers: Timer[];
  constructor();
  }
  export function __startTimeout(callback: () => void, ms: number): Timer;
  export function __startInterval(callback: () => void, ms: number): Timer;
  export class AbortSignal {
  constructor(state: rc<__AbortState>);
  get aborted(): boolean;
  get reason(): string | undefined;
  /** Token nativo para pasar directamente a operaciones cancelables del runtime. */
  token(): CancellationToken;
  /** Registra un oyente para el evento "abort". Devuelve un id para removeListener. */
  onAbort(listener: () => void): number;
  addEventListener(event: string, listener: () => void): number;
  removeAbortListener(id: number): void;
  static abort(reason?: string): AbortSignal;
  static timeout(ms: number): AbortSignal;
  static any(signals: AbortSignal[]): AbortSignal;
  }
  export class AbortController {
  constructor();
  abort(reason?: string): void;
  }
}

declare module "estatic:child_process" {
  export interface SpawnSyncOptions { input?: string }
  export class SpawnSyncReturns {
  status: number;
  stdout: string;
  stderr: string;
  error: Error | undefined;
  constructor(status: number, stdout: string, stderr: string, error: Error | undefined);
  }
  export function spawn(command: string, args?: string[]): ChildProcess;
  export function spawnSync(command: string, args?: string[], options?: SpawnSyncOptions): SpawnSyncReturns;
  export function execSync(command: string, options?: SpawnSyncOptions): Result<string, Error>;
  export default class child_process {
  static spawn(command: string, args?: string[]): ChildProcess;
  static spawnSync(command: string, args?: string[], options?: SpawnSyncOptions): SpawnSyncReturns;
  static execSync(command: string, options?: SpawnSyncOptions): Result<string, Error>;
  }
}

declare module "estatic:date" {
  export function parse(text: string): number;
  export function UTC(year: number, month?: number, date?: number, hours?: number, minutes?: number, seconds?: number, ms?: number): number;
  export function now(): number;
  export default class Date {
  __date: number;
  constructor(value?: number | string, month?: number, date?: number, hours?: number, minutes?: number, seconds?: number, ms?: number);
  static now(): number;
  static parse(text: string): number;
  static UTC(year: number, month?: number, date?: number, hours?: number, minutes?: number, seconds?: number, ms?: number): number;
  getTime(): number;
  valueOf(): number;
  getTimezoneOffset(): number;
  getUTCFullYear(): number;
  getUTCMonth(): number;
  getUTCDate(): number;
  getUTCDay(): number;
  getUTCHours(): number;
  getUTCMinutes(): number;
  getUTCSeconds(): number;
  getUTCMilliseconds(): number;
  getFullYear(): number;
  getMonth(): number;
  getDate(): number;
  getDay(): number;
  getHours(): number;
  getMinutes(): number;
  getSeconds(): number;
  getMilliseconds(): number;
  setTime(time: number): number;
  setUTCFullYear(year: number, month?: number, date?: number): number;
  setUTCMonth(month: number, date?: number): number;
  setUTCDate(date: number): number;
  setUTCHours(hours: number, minutes?: number, seconds?: number, ms?: number): number;
  setUTCMinutes(minutes: number, seconds?: number, ms?: number): number;
  setUTCSeconds(seconds: number, ms?: number): number;
  setUTCMilliseconds(ms: number): number;
  setFullYear(year: number, month?: number, date?: number): number;
  setMonth(month: number, date?: number): number;
  setDate(date: number): number;
  setHours(hours: number, minutes?: number, seconds?: number, ms?: number): number;
  setMinutes(minutes: number, seconds?: number, ms?: number): number;
  setSeconds(seconds: number, ms?: number): number;
  setMilliseconds(ms: number): number;
  partUTC(part: number, t: number): number;
  toISOString(): string;
  toJSON(): string;
  toDateString(): string;
  toTimeString(): string;
  toString(): string;
  toUTCString(): string;
  }
}

declare module "estatic:dns" {
  export function lookup(host: string): Promise<Result<string, Error>>;
  export default class dns {
  static lookup(host: string): Promise<Result<string, Error>>;
  }
}

declare module "estatic:encoding" {
  export interface TextDecoderOptions {
    fatal?: boolean;
    ignoreBOM?: boolean;
  }
  export interface TextEncoderEncodeIntoResult {
    read: number;
    written: number;
  }
  export class TextEncoder {
  constructor();
  encode(input?: string): Uint8Array;
  encodeInto(source: string, destination: ref<Uint8Array>): TextEncoderEncodeIntoResult;
  }
  export class TextDecoder {
  constructor(label?: string, options?: TextDecoderOptions);
  decode(input: constRef<Uint8Array>): Result<string, Error>;
  decode(input: string): Result<string, Error>;
  decode(): Result<string, Error>;
  }
  export function btoa(data: string): Result<string, Error>;
  export function atob(encodedData: string): Result<string, Error>;
  export function bytesToRawString(bytes: constRef<Uint8Array>): string;
  export function rawStringToBytes(data: string): Uint8Array;
  export function rawStringToArrayBuffer(data: string): ArrayBuffer;
  export function arrayBufferToRawString(buffer: constRef<ArrayBuffer>): string;
}

declare module "estatic:events" {
    class __PerfState {
    marks: Map<string, number>;
    constructor();
    }
    class PerformanceEntry {
    constructor(name: string, entryType: string, startTime: number, duration: number);
    }
    class Performance {
    constructor();
    /** Milisegundos monotónicos transcurridos desde timeOrigin. */
    now(): number;
    /** Registra una marca con el instante actual. */
    mark(name: string): PerformanceEntry;
    /** Mide la duración entre dos marcas(o desde startMark hasta ahora). */
    measure(name: string, startMark?: string, endMark?: string): PerformanceEntry;
    clearMarks(name?: string): void;
    }
    function hrtimeNs(): bigint;
    function timeOrigin(): number;
    function now(): number;
    const performance: Performance;
    function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T>;
    function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T>;
    class __AbortListener {
    id: number;
    fn: ();
    constructor(id: number, fn: () => void);
    }
    class __AbortState {
    aborted: boolean;
    reason: string;
    source: CancellationSource;
    listeners: __AbortListener[];
    nextId: number;
    timers: Timer[];
    constructor();
    }
    function __startTimeout(callback: () => void, ms: number): Timer;
    function __startInterval(callback: () => void, ms: number): Timer;
    class AbortSignal {
    constructor(state: rc<__AbortState>);
    get aborted(): boolean;
    get reason(): string | undefined;
    /** Token nativo para pasar directamente a operaciones cancelables del runtime. */
    token(): CancellationToken;
    /** Registra un oyente para el evento "abort". Devuelve un id para removeListener. */
    onAbort(listener: () => void): number;
    addEventListener(event: string, listener: () => void): number;
    removeAbortListener(id: number): void;
    static abort(reason?: string): AbortSignal;
    static timeout(ms: number): AbortSignal;
    static any(signals: AbortSignal[]): AbortSignal;
    }
    class AbortController {
    constructor();
    abort(reason?: string): void;
    }
  export interface EventInit {
    bubbles?: boolean;
    cancelable?: boolean;
    composed?: boolean;
  }
  export interface AddEventListenerOptions {
    once?: boolean;
    signal?: AbortSignal;
  }
  export class __EventFlags {
  defaultPrevented: boolean;
  stopped: boolean;
  stoppedImmediate: boolean;
  constructor();
  }
  export class Event {
  constructor(type: string, init?: EventInit);
  get defaultPrevented(): boolean;
  get cancelBubble(): boolean;
  set cancelBubble(value: boolean);
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
  }
  export interface CustomEventInit<T> {
    detail: T;
    bubbles?: boolean;
    cancelable?: boolean;
    composed?: boolean;
  }
  export class CustomEvent<T> {
  constructor(type: string, init: CustomEventInit<T>);
  get defaultPrevented(): boolean;
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
  }
  export class __TargetListener {
  id: number;
  fn: (event: Event);
  once: boolean;
  constructor(id: number, fn: (event: Event) => void, once: boolean);
  }
  export class __TargetBucket {
  items: __TargetListener[];
  constructor();
  }
  export class __TargetState {
  buckets: Map<string, rc<__TargetBucket>>;
  nextId: number;
  constructor();
  }
  export class EventTarget {
  constructor();
  devuelve un identificador para removeListenerById si se desea quitar. */
  addEventListener(type: string, listener: (event: Event) => void, options?: AddEventListenerOptions): number;
  removeEventListener(type: string, id: number): void;
  dispatchEvent(event: Event): boolean;
  }
}

declare module "estatic:fetch" {
    function stringify<T>(value: T, replacer?: string[], space?: number | string): string;
    function parse<T = JsonValue>(text: string): Result<T, Error>;
    function objectGet(value: constRef<JsonValue>, key: string): JsonValue;
    function objectKeys(value: constRef<JsonValue>): string[];
    function arrayGet(value: constRef<JsonValue>, index: number): JsonValue;
    function arrayLength(value: constRef<JsonValue>): number;
    function asString(value: constRef<JsonValue>): string;
    function asNumber(value: constRef<JsonValue>): number;
    function asBool(value: constRef<JsonValue>): boolean;
    function isObject(value: constRef<JsonValue>): boolean;
    function isArray(value: constRef<JsonValue>): boolean;
    function isString(value: constRef<JsonValue>): boolean;
    function isNumber(value: constRef<JsonValue>): boolean;
    function isBool(value: constRef<JsonValue>): boolean;
    function isNull(value: constRef<JsonValue>): boolean;
    function escape(text: string): string;
    function jsonObjectGet(value: constRef<JsonValue>, key: string): JsonValue;
    function jsonObjectKeys(value: constRef<JsonValue>): string[];
    function jsonArrayGet(value: constRef<JsonValue>, index: number): JsonValue;
    function jsonArrayLength(value: constRef<JsonValue>): number;
    function jsonAsString(value: constRef<JsonValue>): string;
    function jsonAsNumber(value: constRef<JsonValue>): number;
    function jsonAsBool(value: constRef<JsonValue>): boolean;
    function jsonIsObject(value: constRef<JsonValue>): boolean;
    function jsonIsArray(value: constRef<JsonValue>): boolean;
    function jsonIsString(value: constRef<JsonValue>): boolean;
    function jsonIsNumber(value: constRef<JsonValue>): boolean;
    function jsonIsBool(value: constRef<JsonValue>): boolean;
    function jsonIsNull(value: constRef<JsonValue>): boolean;
    function jsonEscape(text: string): string;
    function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T>;
    function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T>;
    class __AbortListener {
    id: number;
    fn: ();
    constructor(id: number, fn: () => void);
    }
    class __AbortState {
    aborted: boolean;
    reason: string;
    source: CancellationSource;
    listeners: __AbortListener[];
    nextId: number;
    timers: Timer[];
    constructor();
    }
    function __startTimeout(callback: () => void, ms: number): Timer;
    function __startInterval(callback: () => void, ms: number): Timer;
    class AbortSignal {
    constructor(state: rc<__AbortState>);
    get aborted(): boolean;
    get reason(): string | undefined;
    /** Token nativo para pasar directamente a operaciones cancelables del runtime. */
    token(): CancellationToken;
    /** Registra un oyente para el evento "abort". Devuelve un id para removeListener. */
    onAbort(listener: () => void): number;
    addEventListener(event: string, listener: () => void): number;
    removeAbortListener(id: number): void;
    static abort(reason?: string): AbortSignal;
    static timeout(ms: number): AbortSignal;
    static any(signals: AbortSignal[]): AbortSignal;
    }
    class AbortController {
    constructor();
    abort(reason?: string): void;
    }
    interface TextDecoderOptions {
      fatal?: boolean;
      ignoreBOM?: boolean;
    }
    interface TextEncoderEncodeIntoResult {
      read: number;
      written: number;
    }
    class TextEncoder {
    constructor();
    encode(input?: string): Uint8Array;
    encodeInto(source: string, destination: ref<Uint8Array>): TextEncoderEncodeIntoResult;
    }
    class TextDecoder {
    constructor(label?: string, options?: TextDecoderOptions);
    decode(input: constRef<Uint8Array>): Result<string, Error>;
    decode(input: string): Result<string, Error>;
    decode(): Result<string, Error>;
    }
    function btoa(data: string): Result<string, Error>;
    function atob(encodedData: string): Result<string, Error>;
    function bytesToRawString(bytes: constRef<Uint8Array>): string;
    function rawStringToBytes(data: string): Uint8Array;
    function rawStringToArrayBuffer(data: string): ArrayBuffer;
    function arrayBufferToRawString(buffer: constRef<ArrayBuffer>): string;
    function encodeURI(uri: string): string;
    function decodeURI(encodedURI: string): Result<string, Error>;
    function encodeURIComponent(component: string): string;
    function decodeURIComponent(encodedComponent: string): Result<string, Error>;
    class __ParamsState {
    names: string[];
    items: string[];
    changed: boolean;
    constructor();
    }
    class URLSearchParams {
    constructor(init?: string);
    constructor(init: Record<string, string>);
    constructor(init: [string, string][]);
    constructor(init: URLSearchParams);
    get size(): number;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string, value?: string): boolean;
    append(name: string, value: string): void;
    delete(name: string, value?: string): void;
    set(name: string, value: string): void;
    sort(): void;
    keys(): string[];
    values(): string[];
    entries(): [string, string][];
    forEach(visit: (value: string, name: string) => void): void;
    toString(): string;
    }
    class __UrlState {
    protocol: string;
    username: string;
    password: string;
    hostname: string;
    port: string;
    pathname: string;
    hash: string;
    query: string;
    plain: boolean;
    searchParams: URLSearchParams;
    constructor();
    }
    class URL {
    constructor(state: rc<__UrlState>);
    static parse(input: string, base?: string): Result<URL, Error>;
    static canParse(input: string, base?: string): boolean;
    get protocol(): string;
    set protocol(value: string);
    get username(): string;
    set username(value: string);
    get password(): string;
    set password(value: string);
    get hostname(): string;
    set hostname(value: string);
    get port(): string;
    set port(value: string);
    get pathname(): string;
    set pathname(value: string);
    get hash(): string;
    set hash(value: string);
    get searchParams(): URLSearchParams;
    get host(): string;
    get origin(): string;
    get search(): string;
    set search(value: string);
    get href(): string;
    toString(): string;
    toJSON(): string;
    }
    function fileURLToPath(url: string): Result<string, Error>;
    function pathToFileURL(path: string): URL;
  export class __HeadersState {
  names: string[];
  values: string[];
  constructor(names: string[], values: string[]);
  }
  export class Headers {
  constructor();
  constructor(names: string[], values: string[]);
  constructor(init: Record<string, string>);
  constructor(init: [string, string][]);
  constructor(other: Headers);
  __find(name: string): number;
  get(name: string): string | null;
  has(name: string): boolean;
  set(name: string, value: string): void;
  append(name: string, value: string): void;
  delete(name: string): void;
  keys(): string[];
  values(): string[];
  entries(): [string, string][];
  forEach(visit: (value: string, name: string) => void): void;
  }
  export interface BlobOptions {
    type?: string;
  }
  export class Blob {
  constructor(parts?: string[], options?: BlobOptions);
  text(): Promise<string>;
  bytes(): Promise<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
  slice(start?: number, end?: number, contentType?: string): Blob;
  }
  export class __FormDataState {
  names: string[];
  values: string[];
  constructor();
  }
  export class FormData {
  constructor();
  append(name: string, value: string): void;
  set(name: string, value: string): void;
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string): boolean;
  delete(name: string): void;
  keys(): string[];
  values(): string[];
  entries(): [string, string][];
  forEach(visit: (value: string, name: string) => void): void;
  toUrlEncoded(): string;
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
  export class Request {
  constructor(url: string, init?: RequestInit);
  text(): Promise<string>;
  bytes(): Promise<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
  json<T = JsonValue>(): Promise<Result<T, Error>>;
  clone(): Request;
  }
  export class Response {
  constructor(body?: string, init?: ResponseInit);
  constructor(url: string, status: number, headers: Headers, body: string);
  text(): Promise<string>;
  bytes(): Promise<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
  blob(): Promise<Blob>;
  json<T = JsonValue>(): Promise<Result<T, Error>>;
  clone(): Response;
  static fromJson<T>(data: T, init?: ResponseInit): Response;
  static redirect(url: string, status?: number): Response;
  }
  export default function fetch(input: string, init?: RequestInit): Promise<Result<Response, Error>>;
  export function fetchRequest(input: Request, init?: RequestInit): Promise<Result<Response, Error>>;
}

declare module "estatic:fs" {
  export interface MakeDirectoryOptions { recursive?: boolean }
  export interface RmOptions { recursive?: boolean }
  export class Stats {
  size: number;
  mtimeMs: number;
  kind: number;
  constructor(kind: number, size: number, mtimeMs: number);
  isFile(): boolean;
  isDirectory(): boolean;
  }
  export function readFileSync(path: string): Result<string, Error>;
  export function writeFileSync(path: string, data: string): Result<boolean, Error>;
  export function appendFileSync(path: string, data: string): Result<boolean, Error>;
  export function copyFileSync(from: string, to: string): Result<boolean, Error>;
  export function renameSync(from: string, to: string): Result<boolean, Error>;
  export function unlinkSync(path: string): Result<boolean, Error>;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: MakeDirectoryOptions): Result<boolean, Error>;
  export function rmSync(path: string, options?: RmOptions): Result<boolean, Error>;
  export function readdirSync(path: string): Result<string[], Error>;
  export function statSync(path: string): Result<Stats, Error>;
  export function readFile(path: string): Promise<Result<string, Error>>;
  export function writeFile(path: string, data: string): Promise<Result<boolean, Error>>;
  export function appendFile(path: string, data: string): Promise<Result<boolean, Error>>;
  export function copyFile(from: string, to: string): Promise<Result<boolean, Error>>;
  export function rename(from: string, to: string): Promise<Result<boolean, Error>>;
  export function unlink(path: string): Promise<Result<boolean, Error>>;
  export class FsEvent {
  name: string;
  mask: number;
  constructor(name: string, mask: number);
  path(): string;
  flags(): number;
  }
  export class FsWatcher {
  id: number;
  constructor(id: number);
  valid(): boolean;
  }
  export function watchFs(path: string, callback: (event: FsEvent) => void, recursive?: boolean): FsWatcher;
  export function unwatchFs(watcher: FsWatcher): void;
  export default class fs {
  static readFileSync(path: string): Result<string, Error>;
  static writeFileSync(path: string, data: string): Result<boolean, Error>;
  static appendFileSync(path: string, data: string): Result<boolean, Error>;
  static copyFileSync(from: string, to: string): Result<boolean, Error>;
  static renameSync(from: string, to: string): Result<boolean, Error>;
  static unlinkSync(path: string): Result<boolean, Error>;
  static existsSync(path: string): boolean;
  static mkdirSync(path: string, options?: MakeDirectoryOptions): Result<boolean, Error>;
  static rmSync(path: string, options?: RmOptions): Result<boolean, Error>;
  static readdirSync(path: string): Result<string[], Error>;
  static statSync(path: string): Result<Stats, Error>;
  static readFile(path: string): Promise<Result<string, Error>>;
  static writeFile(path: string, data: string): Promise<Result<boolean, Error>>;
  static appendFile(path: string, data: string): Promise<Result<boolean, Error>>;
  static copyFile(from: string, to: string): Promise<Result<boolean, Error>>;
  static rename(from: string, to: string): Promise<Result<boolean, Error>>;
  static unlink(path: string): Promise<Result<boolean, Error>>;
  static watchFs(path: string, callback: (event: FsEvent) => void, recursive?: boolean): FsWatcher;
  static unwatchFs(watcher: FsWatcher): void;
  }
}

declare module "estatic:http" {
    class __HeadersState {
    names: string[];
    values: string[];
    constructor(names: string[], values: string[]);
    }
    class Headers {
    constructor();
    constructor(names: string[], values: string[]);
    constructor(init: Record<string, string>);
    constructor(init: [string, string][]);
    constructor(other: Headers);
    __find(name: string): number;
    get(name: string): string | null;
    has(name: string): boolean;
    set(name: string, value: string): void;
    append(name: string, value: string): void;
    delete(name: string): void;
    keys(): string[];
    values(): string[];
    entries(): [string, string][];
    forEach(visit: (value: string, name: string) => void): void;
    }
    interface BlobOptions {
      type?: string;
    }
    class Blob {
    constructor(parts?: string[], options?: BlobOptions);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    slice(start?: number, end?: number, contentType?: string): Blob;
    }
    class __FormDataState {
    names: string[];
    values: string[];
    constructor();
    }
    class FormData {
    constructor();
    append(name: string, value: string): void;
    set(name: string, value: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    delete(name: string): void;
    keys(): string[];
    values(): string[];
    entries(): [string, string][];
    forEach(visit: (value: string, name: string) => void): void;
    toUrlEncoded(): string;
    }
    interface RequestInit {
      method?: string;
      headers?: Record<string, string>;
      headersList?: Headers;
      body?: string | Uint8Array | FormData;
      signal?: AbortSignal;
    }
    interface ResponseInit {
      status?: number;
      statusText?: string;
      headers?: Record<string, string>;
      headersList?: Headers;
    }
    class Request {
    constructor(url: string, init?: RequestInit);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    json<T = JsonValue>(): Promise<Result<T, Error>>;
    clone(): Request;
    }
    class FetchResponse {
    constructor(body?: string, init?: ResponseInit);
    constructor(url: string, status: number, headers: Headers, body: string);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    blob(): Promise<Blob>;
    json<T = JsonValue>(): Promise<Result<T, Error>>;
    clone(): Response;
    static fromJson<T>(data: T, init?: ResponseInit): Response;
    static redirect(url: string, status?: number): Response;
    }
    function fetchRequest(input: Request, init?: RequestInit): Promise<Result<Response, Error>>;
  export function createServer(): Server;
  export function param(request: Request, name: string): string;
  export function query(request: Request, name: string): string;
  export function header(request: Request, name: string): string;
  export function express(): Server;
  export function server(): Server;
  export function get(url: string): Promise<Result<HttpClientResponse, string>>;
  export function post(url: string, body: string, contentType?: string): Promise<Result<HttpClientResponse, string>>;
  export function fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>>;
  export function websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void;
  export function wsSend(id: number, text: string): boolean;
  export function wsClose(id: number): void;
  export function wsPath(id: number): string;
  export function wsParam(id: number, name: string): string;
  export function wsQuery(id: number, name: string): string;
  export function wsHeader(id: number, name: string): string;
  export function wsBroadcast(path: string, text: string): number;
  export function wsCount(): number;
  export default class http {
  static createServer(): Server;
  static param(request: Request, name: string): string;
  static query(request: Request, name: string): string;
  static header(request: Request, name: string): string;
  static websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void;
  static wsSend(id: number, text: string): boolean;
  static wsClose(id: number): void;
  static wsPath(id: number): string;
  static wsParam(id: number, name: string): string;
  static wsQuery(id: number, name: string): string;
  static wsHeader(id: number, name: string): string;
  static wsBroadcast(path: string, text: string): number;
  static wsCount(): number;
  static express(): Server;
  static server(): Server;
  static get(url: string): Promise<Result<HttpClientResponse, string>>;
  static post(url: string, body: string, contentType?: string): Promise<Result<HttpClientResponse, string>>;
  static fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>>;
  }
}

declare module "estatic:http/drogon" {
    class __HeadersState {
    names: string[];
    values: string[];
    constructor(names: string[], values: string[]);
    }
    class Headers {
    constructor();
    constructor(names: string[], values: string[]);
    constructor(init: Record<string, string>);
    constructor(init: [string, string][]);
    constructor(other: Headers);
    __find(name: string): number;
    get(name: string): string | null;
    has(name: string): boolean;
    set(name: string, value: string): void;
    append(name: string, value: string): void;
    delete(name: string): void;
    keys(): string[];
    values(): string[];
    entries(): [string, string][];
    forEach(visit: (value: string, name: string) => void): void;
    }
    interface BlobOptions {
      type?: string;
    }
    class Blob {
    constructor(parts?: string[], options?: BlobOptions);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    slice(start?: number, end?: number, contentType?: string): Blob;
    }
    class __FormDataState {
    names: string[];
    values: string[];
    constructor();
    }
    class FormData {
    constructor();
    append(name: string, value: string): void;
    set(name: string, value: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    delete(name: string): void;
    keys(): string[];
    values(): string[];
    entries(): [string, string][];
    forEach(visit: (value: string, name: string) => void): void;
    toUrlEncoded(): string;
    }
    interface RequestInit {
      method?: string;
      headers?: Record<string, string>;
      headersList?: Headers;
      body?: string | Uint8Array | FormData;
      signal?: AbortSignal;
    }
    interface ResponseInit {
      status?: number;
      statusText?: string;
      headers?: Record<string, string>;
      headersList?: Headers;
    }
    class Request {
    constructor(url: string, init?: RequestInit);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    json<T = JsonValue>(): Promise<Result<T, Error>>;
    clone(): Request;
    }
    class FetchResponse {
    constructor(body?: string, init?: ResponseInit);
    constructor(url: string, status: number, headers: Headers, body: string);
    text(): Promise<string>;
    bytes(): Promise<Uint8Array>;
    arrayBuffer(): Promise<ArrayBuffer>;
    blob(): Promise<Blob>;
    json<T = JsonValue>(): Promise<Result<T, Error>>;
    clone(): Response;
    static fromJson<T>(data: T, init?: ResponseInit): Response;
    static redirect(url: string, status?: number): Response;
    }
    function fetchRequest(input: Request, init?: RequestInit): Promise<Result<Response, Error>>;
  export function createServer(): Server;
  export function param(request: Request, name: string): string;
  export function query(request: Request, name: string): string;
  export function header(request: Request, name: string): string;
  export function express(): Server;
  export function server(): Server;
  export function get(url: string): Promise<Result<HttpClientResponse, string>>;
  export function post(url: string, body: string, contentType?: string): Promise<Result<HttpClientResponse, string>>;
  export function fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>>;
  export function websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void;
  export function wsSend(id: number, text: string): boolean;
  export function wsClose(id: number): void;
  export function wsPath(id: number): string;
  export function wsParam(id: number, name: string): string;
  export function wsQuery(id: number, name: string): string;
  export function wsHeader(id: number, name: string): string;
  export function wsBroadcast(path: string, text: string): number;
  export function wsCount(): number;
  export default class http {
  static createServer(): Server;
  static param(request: Request, name: string): string;
  static query(request: Request, name: string): string;
  static header(request: Request, name: string): string;
  static websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void;
  static wsSend(id: number, text: string): boolean;
  static wsClose(id: number): void;
  static wsPath(id: number): string;
  static wsParam(id: number, name: string): string;
  static wsQuery(id: number, name: string): string;
  static wsHeader(id: number, name: string): string;
  static wsBroadcast(path: string, text: string): number;
  static wsCount(): number;
  static express(): Server;
  static server(): Server;
  static get(url: string): Promise<Result<HttpClientResponse, string>>;
  static post(url: string, body: string, contentType?: string): Promise<Result<HttpClientResponse, string>>;
  static fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>>;
  }
}

declare module "estatic:json" {
  export function stringify<T>(value: T, replacer?: string[], space?: number | string): string;
  export function parse<T = JsonValue>(text: string): Result<T, Error>;
  export function objectGet(value: constRef<JsonValue>, key: string): JsonValue;
  export function objectKeys(value: constRef<JsonValue>): string[];
  export function arrayGet(value: constRef<JsonValue>, index: number): JsonValue;
  export function arrayLength(value: constRef<JsonValue>): number;
  export function asString(value: constRef<JsonValue>): string;
  export function asNumber(value: constRef<JsonValue>): number;
  export function asBool(value: constRef<JsonValue>): boolean;
  export function isObject(value: constRef<JsonValue>): boolean;
  export function isArray(value: constRef<JsonValue>): boolean;
  export function isString(value: constRef<JsonValue>): boolean;
  export function isNumber(value: constRef<JsonValue>): boolean;
  export function isBool(value: constRef<JsonValue>): boolean;
  export function isNull(value: constRef<JsonValue>): boolean;
  export function escape(text: string): string;
  export function jsonObjectGet(value: constRef<JsonValue>, key: string): JsonValue;
  export function jsonObjectKeys(value: constRef<JsonValue>): string[];
  export function jsonArrayGet(value: constRef<JsonValue>, index: number): JsonValue;
  export function jsonArrayLength(value: constRef<JsonValue>): number;
  export function jsonAsString(value: constRef<JsonValue>): string;
  export function jsonAsNumber(value: constRef<JsonValue>): number;
  export function jsonAsBool(value: constRef<JsonValue>): boolean;
  export function jsonIsObject(value: constRef<JsonValue>): boolean;
  export function jsonIsArray(value: constRef<JsonValue>): boolean;
  export function jsonIsString(value: constRef<JsonValue>): boolean;
  export function jsonIsNumber(value: constRef<JsonValue>): boolean;
  export function jsonIsBool(value: constRef<JsonValue>): boolean;
  export function jsonIsNull(value: constRef<JsonValue>): boolean;
  export function jsonEscape(text: string): string;
  export default class JSON {
  static stringify<T>(value: T, replacer?: string[], space?: number | string): string;
  static parse<T = JsonValue>(text: string): Result<T, Error>;
  static objectGet(value: constRef<JsonValue>, key: string): JsonValue;
  static objectKeys(value: constRef<JsonValue>): string[];
  static arrayGet(value: constRef<JsonValue>, index: number): JsonValue;
  static arrayLength(value: constRef<JsonValue>): number;
  static asString(value: constRef<JsonValue>): string;
  static asNumber(value: constRef<JsonValue>): number;
  static asBool(value: constRef<JsonValue>): boolean;
  static isObject(value: constRef<JsonValue>): boolean;
  static isArray(value: constRef<JsonValue>): boolean;
  static isString(value: constRef<JsonValue>): boolean;
  static isNumber(value: constRef<JsonValue>): boolean;
  static isBool(value: constRef<JsonValue>): boolean;
  static isNull(value: constRef<JsonValue>): boolean;
  static escape(text: string): string;
  }
}

declare module "estatic:math" {
  export const E: number;
  export const LN10: number;
  export const LN2: number;
  export const LOG10E: number;
  export const LOG2E: number;
  export const PI: number;
  export const SQRT1_2: number;
  export const SQRT2: number;
  export function round(x: number): number;
  export function sign(x: number): number;
  export function pow(x: number, y: number): number;
  export function min(...values: number[]): number;
  export function max(...values: number[]): number;
  export function hypot(...values: number[]): number;
  export default class Math {
  static E: number;
  static LN10: number;
  static LN2: number;
  static LOG10E: number;
  static LOG2E: number;
  static PI: number;
  static SQRT1_2: number;
  static SQRT2: number;
  static abs(x: number): number;
  static acos(x: number): number;
  static acosh(x: number): number;
  static asin(x: number): number;
  static asinh(x: number): number;
  static atan(x: number): number;
  static atan2(y: number, x: number): number;
  static atanh(x: number): number;
  static cbrt(x: number): number;
  static ceil(x: number): number;
  static clz32(x: number): number;
  static cos(x: number): number;
  static cosh(x: number): number;
  static exp(x: number): number;
  static expm1(x: number): number;
  static floor(x: number): number;
  static fround(x: number): number;
  static hypot(...values: number[]): number;
  static imul(a: number, b: number): number;
  static log(x: number): number;
  static log10(x: number): number;
  static log1p(x: number): number;
  static log2(x: number): number;
  static max(...values: number[]): number;
  static min(...values: number[]): number;
  static pow(x: number, y: number): number;
  static random(): number;
  static round(x: number): number;
  static sign(x: number): number;
  static sin(x: number): number;
  static sinh(x: number): number;
  static sqrt(x: number): number;
  static tan(x: number): number;
  static tanh(x: number): number;
  static trunc(x: number): number;
  }
}

declare module "estatic:meta" {
  export class ParamInfo {
  name: string;
  type: string;
  index: number;
  hasDefault: boolean;
  isRest: boolean;
  constructor(name: string, type: string, index: number, hasDefault: boolean, isRest: boolean);
  }
  export class FuncInfo {
  name: string;
  params: ParamInfo[];
  returnType: string;
  isAsync: boolean;
  module: string;
  line: number;
  constructor(name: string, params: ParamInfo[], returnType: string, isAsync: boolean, module: string, line: number);
  }
  export class FieldInfo {
  name: string;
  type: string;
  optional: boolean;
  isReadonly: boolean;
  visibility: string;
  hasDefault: boolean;
  constructor(name: string, type: string, optional: boolean, isReadonly: boolean, visibility: string, hasDefault: boolean);
  }
  export class MethodInfo {
  name: string;
  returnType: string;
  paramCount: number;
  isAsync: boolean;
  isStatic: boolean;
  visibility: string;
  constructor(name: string, returnType: string, paramCount: number, isAsync: boolean, isStatic: boolean, visibility: string);
  }
  export function nameof<T>(): string;
  export function nameof<T>(target: T): string;
  export function nameof<T>(target?: T): string;
  export function typeName<T>(): string;
  export function typeName<T>(value: T): string;
  export function typeName<T>(value?: T): string;
  export function funcInfo<T>(fn: T): FuncInfo;
  export function paramNames<T>(fn: T): string[];
  export function currentFunction(): string;
  export function currentParams(): string[];
  export function callerName(): string;
  export function callerLine(): number;
  export function argText<T>(param: T): string;
  export function fieldNames<T>(): string[];
  export function fieldsOf<T>(): FieldInfo[];
  export function methodsOf<T>(): MethodInfo[];
  export function enumValues<E>(): string[];
  export function hasField<T>(name: string): boolean;
  export function isSameType<A, B>(): boolean;
  export function forEachField<T>(obj: T, visit: (name: string, value: T[keyof T]) => void): void;
  export function staticAssert(condition: boolean, message?: string): void;
  export function compileError(message: string): void;
  export function compileWarning(message: string): void;
  export function embedText(path: string): string;
  export function embedBytes(path: string): number[];
  export function buildEnv(name: string, fallback?: string): string;
}

declare module "estatic:net" {
  export class Socket {
  connection: TcpConnection;
  constructor(connection: TcpConnection);
  read(maxBytes?: number): Promise<Result<string, Error>>;
  write(data: string): Promise<Result<number, Error>>;
  readUntil(maxBytes: number, timeout: number, token: CancellationToken): Promise<Result<string, Error>>;
  writeUntil(data: string, timeout: number, token: CancellationToken): Promise<Result<number, Error>>;
  end(): void;
  destroy(): void;
  }
  export class Server {
  listener: TcpListener;
  constructor(listener: TcpListener);
  accept(): Promise<Result<Socket, Error>>;
  acceptUntil(timeout: number, token: CancellationToken): Promise<Result<Socket, Error>>;
  close(): void;
  }
  export function listen(port: number, host?: string): Result<Server, Error>;
  export function connect(port: number, host?: string): Promise<Result<Socket, Error>>;
  export function connectUntil(port: number, host: string, timeout: number): Promise<Result<Socket, Error>>;
  export default class net {
  static listen(port: number, host?: string): Result<Server, Error>;
  static connect(port: number, host?: string): Promise<Result<Socket, Error>>;
  }
}

declare module "estatic:number" {
  export const NaN: number;
  export const Infinity: number;
  export function toFixed(x: number, digits?: number): string;
  export function toExponential(x: number, digits?: number): string;
  export function toPrecision(x: number, precision?: number): string;
  export function toString(x: number, radix?: number): string;
  export function isNaN(x: number): boolean;
  export function isFinite(x: number): boolean;
  export function isInteger(x: number): boolean;
  export function isSafeInteger(x: number): boolean;
  export function parseFloat(text: string): number;
  export function parseInt(text: string, radix?: number): number;
  export default class Number {
  static EPSILON: number;
  static MAX_SAFE_INTEGER: number;
  static MIN_SAFE_INTEGER: number;
  static MAX_VALUE: number;
  static MIN_VALUE: number;
  static POSITIVE_INFINITY: number;
  static NEGATIVE_INFINITY: number;
  static NaN: number;
  static isNaN(x: number): boolean;
  static isFinite(x: number): boolean;
  static isInteger(x: number): boolean;
  static isSafeInteger(x: number): boolean;
  static parseFloat(text: string): number;
  static parseInt(text: string, radix?: number): number;
  }
  export function __filled<T>(count: number, value: T): T[];
}

declare module "estatic:path" {
  export const sep: string;
  export const delimiter: string;
  export function normalizePath(path: string): string;
  export function pathDirectory(path: string): string;
  export interface ParsedPath { root: string; dir: string; base: string; ext: string; name: string }
  export function isAbsolute(path: string): boolean;
  export function normalize(path: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function relative(from: string, to: string): string;
  export function dirname(path: string): string;
  export function basename(path: string, ext?: string): string;
  export function extname(path: string): string;
  export function parse(path: string): ParsedPath;
  export function format(parts: ParsedPath): string;
  export default class path {
  static sep: string;
  static delimiter: string;
  static isAbsolute(p: string): boolean;
  static normalize(p: string): string;
  static join(...paths: string[]): string;
  static resolve(...paths: string[]): string;
  static relative(from: string, to: string): string;
  static dirname(p: string): string;
  static basename(p: string, ext?: string): string;
  static extname(p: string): string;
  static parse(p: string): ParsedPath;
  static format(parts: ParsedPath): string;
  }
}

declare module "estatic:perf" {
  export class __PerfState {
  marks: Map<string, number>;
  constructor();
  }
  export class PerformanceEntry {
  constructor(name: string, entryType: string, startTime: number, duration: number);
  }
  export class Performance {
  constructor();
  /** Milisegundos monotónicos transcurridos desde timeOrigin. */
  now(): number;
  /** Registra una marca con el instante actual. */
  mark(name: string): PerformanceEntry;
  /** Mide la duración entre dos marcas(o desde startMark hasta ahora). */
  measure(name: string, startMark?: string, endMark?: string): PerformanceEntry;
  clearMarks(name?: string): void;
  }
  export function hrtimeNs(): bigint;
  export function timeOrigin(): number;
  export function now(): number;
  export const performance: Performance;
}

declare module "estatic:process" {
    function argumentOf(index: number): string;
    function argumentTotal(): number;
    function exitWith(code: number): void;
  export class Process {
  argv: string[];
  argc: number;
  env: Record<string, string>;
  platform: string;
  pid: number;
  stdin: ProcessReadable;
  stdout: ProcessWritable;
  stderr: ProcessWritable;
  constructor();
  cwd(): string;
  exit(code?: number): void;
  }
  const process: Process;
  export default process;
  export function argument(index: number): string;
  export function argumentCount(): number;
  export function exitProcess(code: number): void;
}

declare module "estatic:process/args" {
  export function argument(index: number): string;
  export function argumentCount(): number;
  export function exitProcess(code: number): void;
}

declare module "estatic:regexp" {
  export class CompiledRegex {
  source: string;
  flags: string;
  code: i32[];
  classes: u32[];
  literals: string;
  groupNames: string[];
  meta: i32[];
  error: string;
  constructor(source: string, flags: string, code: i32[], classes: u32[], literals: string, groupNames: string[], meta: i32[], error: string);
  }
  export function compileRegex(pattern: string, flags?: string): CompiledRegex;
  export function defineRegex(name: string, pattern: string, flags?: string): string;
  export default class RegExp {
  source: string;
  flags: string;
  lastIndex: number;
  global: boolean;
  ignoreCase: boolean;
  multiline: boolean;
  dotAll: boolean;
  sticky: boolean;
  unicode: boolean;
  hasIndices: boolean;
  lastMatchIndex: number;
  code: i32[];
  classes: u32[];
  literals: string;
  groupNames: string[];
  meta: i32[];
  lastOffsets: i32[];
  lastGroups: string[];
  constructor(pattern: string, flags?: string);
  exec(text: string): string[] | undefined;
  test(text: string): boolean;
  /** Pares `[inicio, fin]` del último match y cada grupo(equivalente al flag `d` / `indices`). */
  lastIndices(): number[];
  toString(): string;
  }
  export function staticRegex(comp: CompiledRegex): RegExp;
}

declare module "estatic:stream" {
  export interface StreamReadResult<T> {
    value: T | undefined;
    done: boolean;
  }
  export class __QueueState<T> {
  items: T[];
  head: number;
  closed: boolean;
  errored: boolean;
  errorMessage: string;
  locked: boolean;
  waiters: (();
  constructor();
  }
  export class ReadableStreamDefaultController<T> {
  constructor(state: rc<__QueueState<T>>);
  enqueue(chunk: T): void;
  close(): void;
  error(message: string): void;
  }
  export interface UnderlyingSource<T> {
    start?: (controller: rc<ReadableStreamDefaultController<T>>) => void;
    cancel?: (reason?: string) => void;
  }
  export class ReadableStreamDefaultReader<T> {
  constructor(state: rc<__QueueState<T>>);
  read(): Promise<StreamReadResult<T>>;
  cancel(reason?: string): Promise<void>;
  releaseLock(): void;
  }
  export class ReadableStream<T> {
  constructor(source?: UnderlyingSource<T>);
  static from<T>(items: T[]): ReadableStream<T>;
  get locked(): boolean;
  getReader(): ReadableStreamDefaultReader<T>;
  cancel(reason?: string): Promise<void>;
  pipeTo(destination: WritableStream<T>): Promise<void>;
  pipeThrough<O>(transform: TransformStream<T, O>): ReadableStream<O>;
  }
  export interface UnderlyingSink<T> {
    write?: (chunk: T) => void;
    close?: () => void;
    abort?: (reason?: string) => void;
  }
  export class __WritableState<T> {
  onWrite: ((chunk: T);
  onClose: (();
  onAbort: ((reason?: string);
  closed: boolean;
  locked: boolean;
  constructor();
  }
  export class WritableStreamDefaultWriter<T> {
  constructor(state: rc<__WritableState<T>>);
  write(chunk: T): Promise<void>;
  close(): Promise<void>;
  abort(reason?: string): Promise<void>;
  releaseLock(): void;
  }
  export class WritableStream<T> {
  constructor(sink?: UnderlyingSink<T>);
  get locked(): boolean;
  getWriter(): WritableStreamDefaultWriter<T>;
  close(): Promise<void>;
  abort(reason?: string): Promise<void>;
  }
  export class TransformStreamDefaultController<O> {
  constructor(state: rc<__QueueState<O>>);
  enqueue(chunk: O): void;
  terminate(): void;
  }
  export interface Transformer<I, O> {
    transform?: (chunk: I, controller: rc<TransformStreamDefaultController<O>>) => void;
    flush?: (controller: rc<TransformStreamDefaultController<O>>) => void;
  }
  export class TransformStream<I, O> {
  constructor(transformer?: Transformer<I, O>);
  }
}

declare module "estatic:terminal" {
  export function write(text: string): boolean;
  export function writeLine(text: string): boolean;
  export function flush(): boolean;
  export function isTTY(): boolean;
  export function supportsAnsi(): boolean;
  export function columns(): number;
  export function rows(): number;
  export function color(name: string): boolean;
  export function background(name: string): boolean;
  export function style(name: string): boolean;
  export function reset(): boolean;
  export function clear(): boolean;
  export function clearLine(): boolean;
  export function moveTo(column: number, row: number): boolean;
  export function moveBy(columns: number, rows: number): boolean;
  export function hideCursor(): boolean;
  export function showCursor(): boolean;
  export default class terminal {
  static write(text: string): boolean;
  static writeLine(text: string): boolean;
  static flush(): boolean;
  static isTTY(): boolean;
  static supportsAnsi(): boolean;
  static columns(): number;
  static rows(): number;
  static color(name: string): boolean;
  static background(name: string): boolean;
  static style(name: string): boolean;
  static reset(): boolean;
  static clear(): boolean;
  static clearLine(): boolean;
  static moveTo(column: number, row: number): boolean;
  static moveBy(columns: number, rows: number): boolean;
  static hideCursor(): boolean;
  static showCursor(): boolean;
  }
}

declare module "estatic:test" {
  export class TestSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  constructor(total: number, passed: number, failed: number, skipped: number, durationMs: number);
  }
  export function beginSuite(name: string): void;
  export function endSuite(): void;
  export function describe(name: string, fn: () => void): void;
  export function context(name: string, fn: () => void): void;
  export function beforeEach(fn: () => void): void;
  export function afterEach(fn: () => void): void;
  export function test(name: string, fn: () => void): void;
  export function testAsync(name: string, fn: () => Promise<void>): Promise<void>;
  export function skip(name: string, _fn: () => void): void;
  export function summary(): TestSummary;
  export function report(): TestSummary;
  export function resetTests(): void;
  export function assert(condition: boolean, message?: string, expr?: string, fn?: string, line?: number): void;
  export function assertFalse(condition: boolean, message?: string, expr?: string, fn?: string, line?: number): void;
  export function assertEq<T>(actual: T, expected: T, message?: string, actualExpr?: string, expectedExpr?: string, fn?: string, line?: number): void;
  export function assertNeq<T>(actual: T, unexpected: T, message?: string, actualExpr?: string, unexpectedExpr?: string, fn?: string, line?: number): void;
  export function assertApprox(actual: number, expected: number, epsilon?: number, message?: string, actualExpr?: string, fn?: string, line?: number): void;
  export function assertArrayEq<T>(actual: constRef<T[]>, expected: constRef<T[]>, message?: string, actualExpr?: string, fn?: string, line?: number): void;
  export function assertContains(haystack: string, needle: string, message?: string, haystackExpr?: string, fn?: string, line?: number): void;
  export function assertGt(actual: number, bound: number, message?: string, actualExpr?: string, boundExpr?: string, fn?: string, line?: number): void;
  export function assertGte(actual: number, bound: number, message?: string, actualExpr?: string, boundExpr?: string, fn?: string, line?: number): void;
  export function assertLt(actual: number, bound: number, message?: string, actualExpr?: string, boundExpr?: string, fn?: string, line?: number): void;
  export function assertLte(actual: number, bound: number, message?: string, actualExpr?: string, boundExpr?: string, fn?: string, line?: number): void;
  export function fail(message?: string, fn?: string, line?: number): void;
}

declare module "estatic:timers" {
    function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T>;
    function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T>;
    class __AbortListener {
    id: number;
    fn: ();
    constructor(id: number, fn: () => void);
    }
    class __AbortState {
    aborted: boolean;
    reason: string;
    source: CancellationSource;
    listeners: __AbortListener[];
    nextId: number;
    timers: Timer[];
    constructor();
    }
    function __startTimeout(callback: () => void, ms: number): Timer;
    function __startInterval(callback: () => void, ms: number): Timer;
    class AbortSignal {
    constructor(state: rc<__AbortState>);
    get aborted(): boolean;
    get reason(): string | undefined;
    /** Token nativo para pasar directamente a operaciones cancelables del runtime. */
    token(): CancellationToken;
    /** Registra un oyente para el evento "abort". Devuelve un id para removeListener. */
    onAbort(listener: () => void): number;
    addEventListener(event: string, listener: () => void): number;
    removeAbortListener(id: number): void;
    static abort(reason?: string): AbortSignal;
    static timeout(ms: number): AbortSignal;
    static any(signals: AbortSignal[]): AbortSignal;
    }
    class AbortController {
    constructor();
    abort(reason?: string): void;
    }
  export class Timeout {
  constructor(timer: Timer);
  ref(): Timeout;
  unref(): Timeout;
  hasRef(): boolean;
  close(): void;
  valid(): boolean;
  }
  export function setTimeout(callback: () => void, delayMs?: number): Timeout;
  export function clearTimeout(handle: Timeout | undefined): void;
  export function clearTimeout(handle: Timer | undefined): void;
  export function setInterval(callback: () => void, intervalMs?: number): Timeout;
  export function clearInterval(handle: Timeout | undefined): void;
  export function clearInterval(handle: Timer | undefined): void;
  export function setImmediate(callback: () => void): Timeout;
  export function clearImmediate(handle: Timeout | undefined): void;
  export function clearImmediate(handle: Timer | undefined): void;
  export function queueMicrotask(callback: () => void): void;
  export function delay(ms?: number): Promise<void>;
  export function delayValue<T>(ms: number, value: T): Promise<T>;
}

declare module "estatic:tls" {
  export interface TlsOptions { cert: string; key: string }
  export interface TlsConnectOptions {
    
    ca?: string;
    
    servername?: string;
    
    rejectUnauthorized?: boolean;
    
    timeout?: number;
  }
  export class TlsSocket {
  connection: TlsConnection;
  constructor(connection: TlsConnection);
  read(maxBytes?: number, timeout?: number): Promise<Result<string, Error>>;
  write(data: string, timeout?: number): Promise<Result<number, Error>>;
  end(): void;
  destroy(): void;
  }
  export class TlsServer {
  context: TlsContext;
  listener: Optional<TcpListener>;
  constructor(context: TlsContext);
  listen(port: number, host?: string): Result<boolean, Error>;
  accept(timeout?: number): Promise<Result<TlsSocket, Error>>;
  close(): void;
  }
  export function createServer(options: TlsOptions): Result<TlsServer, Error>;
  export function connect(port: number, host: string, options?: TlsConnectOptions): Promise<Result<TlsSocket, Error>>;
  export default class tls {
  static createServer(options: TlsOptions): Result<TlsServer, Error>;
  static connect(port: number, host: string, options?: TlsConnectOptions): Promise<Result<TlsSocket, Error>>;
  }
}

declare module "estatic:url" {
  export function encodeURI(uri: string): string;
  export function decodeURI(encodedURI: string): Result<string, Error>;
  export function encodeURIComponent(component: string): string;
  export function decodeURIComponent(encodedComponent: string): Result<string, Error>;
  export class __ParamsState {
  names: string[];
  items: string[];
  changed: boolean;
  constructor();
  }
  export class URLSearchParams {
  constructor(init?: string);
  constructor(init: Record<string, string>);
  constructor(init: [string, string][]);
  constructor(init: URLSearchParams);
  get size(): number;
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string, value?: string): boolean;
  append(name: string, value: string): void;
  delete(name: string, value?: string): void;
  set(name: string, value: string): void;
  sort(): void;
  keys(): string[];
  values(): string[];
  entries(): [string, string][];
  forEach(visit: (value: string, name: string) => void): void;
  toString(): string;
  }
  export class __UrlState {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  hash: string;
  query: string;
  plain: boolean;
  searchParams: URLSearchParams;
  constructor();
  }
  export class URL {
  constructor(state: rc<__UrlState>);
  static parse(input: string, base?: string): Result<URL, Error>;
  static canParse(input: string, base?: string): boolean;
  get protocol(): string;
  set protocol(value: string);
  get username(): string;
  set username(value: string);
  get password(): string;
  set password(value: string);
  get hostname(): string;
  set hostname(value: string);
  get port(): string;
  set port(value: string);
  get pathname(): string;
  set pathname(value: string);
  get hash(): string;
  set hash(value: string);
  get searchParams(): URLSearchParams;
  get host(): string;
  get origin(): string;
  get search(): string;
  set search(value: string);
  get href(): string;
  toString(): string;
  toJSON(): string;
  }
  export function fileURLToPath(url: string): Result<string, Error>;
  export function pathToFileURL(path: string): URL;
}

declare module "estatic:websocket" {
  export interface WebSocketOptions {
    
    headers?: Record<string, string>;
    
    timeout?: number;
    
    maxMessage?: number;
    
    ca?: string;
    rejectUnauthorized?: boolean;
  }
  export interface WebSocketMessage { data: string; binary: boolean }
  export class WebSocketConnection {
  plain: Optional<Socket>;
  secure: Optional<TlsSocket>;
  input: string;
  output: string;
  writing: boolean;
  maxMessage: number;
  parts: string;
  partsBinary: boolean;
  partial: boolean;
  closeSent: boolean;
  finished: boolean;
  code: number;
  reason: string;
  constructor();
  }
  export class WebSocket {
  connection: rc<WebSocketConnection>;
  constructor(connection: rc<WebSocketConnection>);
  send(text: string): Promise<Result<boolean, Error>>;
  sendBytes(data: string): Promise<Result<boolean, Error>>;
  /** Siguiente mensaje. Si se agota el plazo da error, pero la conexión sigue abierta. */
  receive(timeout?: number): Promise<Result<WebSocketMessage, Error>>;
  /** Se despide y corta. */
  close(code?: number, reason?: string): Promise<void>;
  /** Corta sin despedirse: quien espera en receive recibe un error. */
  destroy(): void;
  isOpen(): boolean;
  /** 0 mientras está abierta. */
  closeCode(): number;
  closeReason(): string;
  }
  export function connect(url: string, options?: WebSocketOptions): Promise<Result<WebSocket, Error>>;
}

declare module "estatic:worker_threads" {
  export class Worker {
  threadId: number;
  constructor(filename: string);
  constructor(filename: string, options: unknown);
  on<T>(event: "message", listener: (value: T) => void): Worker;
  on(event: "messageerror", listener: (error: Error) => void): Worker;
  on(event: "online", listener: () => void): Worker;
  on(event: "error", listener: (error: Error) => void): Worker;
  on(event: "exit", listener: (code: number) => void): Worker;
  once<T>(event: "message", listener: (value: T) => void): Worker;
  once(event: "messageerror", listener: (error: Error) => void): Worker;
  once(event: "online", listener: () => void): Worker;
  once(event: "error", listener: (error: Error) => void): Worker;
  once(event: "exit", listener: (code: number) => void): Worker;
  removeAllListeners(event: string): Worker;
  postMessage<T>(value: T): void;
  terminate(): Promise<number>;
  ref(): void;
  unref(): void;
  }
  export class MessagePort {
  on<T>(event: "message", listener: (value: T) => void): MessagePort;
  on(event: "messageerror", listener: (error: Error) => void): MessagePort;
  once<T>(event: "message", listener: (value: T) => void): MessagePort;
  removeAllListeners(event: string): MessagePort;
  postMessage<T>(value: T): void;
  close(): void;
  }
  export class WorkerData {
  }
  export const isMainThread: boolean;
  export const threadId: number;
  export const parentPort: MessagePort | undefined;
  export const workerData: WorkerData;
  export function fail(error: Error): void;
}

declare module "estatic:crypto" {
  export function randomBytes(size: number): string;
  export function hash(algorithm: "md5" | "sha1" | "sha256" | "sha384" | "sha512", data: string): string;
  export function hmac(algorithm: "md5" | "sha1" | "sha256" | "sha384" | "sha512", key: string, data: string): string;
  export function sha256(data: string): string;
  export function sha512(data: string): string;
  export function hmacSha256(key: string, data: string): string;
  export function hkdfSha256(secret: string, salt: string, info: string, length: number): string;
  export function pbkdf2Sha256(password: string, salt: string, iterations: number, length: number): string;
  export function timingSafeEqual(a: string, b: string): boolean;
  export function aesGcmEncrypt(key: string, iv: string, data: string, aad?: string): Result<string, string>;
  export function aesGcmDecrypt(key: string, iv: string, data: string, aad?: string): Result<string, string>;
  export function aesCbcEncrypt(key: string, iv: string, data: string): Result<string, string>;
  export function aesCbcDecrypt(key: string, iv: string, data: string): Result<string, string>;
  export function aesCtr(key: string, iv: string, data: string): Result<string, string>;
  export function x25519PublicKey(privateKey: string): Result<string, string>;
  export function x25519(privateKey: string, publicKey: string): Result<string, string>;
  export function ed25519PublicKey(privateKey: string): Result<string, string>;
  export function ed25519Sign(privateKey: string, data: string): Result<string, string>;
  export function ed25519Verify(publicKey: string, data: string, signature: string): boolean;
  export function xeddsaSign(privateKey: string, data: string): Result<string, string>;
  export function xeddsaVerify(publicKey: string, data: string, signature: string): boolean;
  export function toHex(data: string): string;
  export function fromHex(text: string): Result<string, string>;
  export function toBase64(data: string): string;
  export function fromBase64(text: string): Result<string, string>;
  export function fromBytes(values: number[]): string;
}

declare module "estatic:dynlib" {
  export function openLibrary(path: string): Result<number, string>;
  export function closeLibrary(handle: number): boolean;
  export function libraryExports(handle: number): string;
  export function callLibrary(handle: number, name: string, args: string[]): Result<string, string>;
  export function encodeList(items: string[]): string;
  export function decodeList(text: string): Result<string[], string>;
}

declare module "estatic:zlib" {
  export function crc32(data: string): number;
  export function adler32(data: string): number;
  export function version(): string;
  export function deflate(data: string, level: number): string;
  export function inflate(data: string, size: number): string;
  export function inflateAll(data: string, limit?: number): Result<string, string>;
}
