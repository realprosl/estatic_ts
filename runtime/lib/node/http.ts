// node:http con --node-imports: el servidor. HTTP/1.1 sobre los sockets del bucle de eventos
// (libuv), en un solo hilo como Node: createServer((req, res) => …), listen y close.
//
// Los trozos de req.on("data") y de res.write son strings (en Node, los de req son Buffer).
@include("runtime/lib/node/http.hpp")
import { NodeError, __nodeFailure, __toNumber } from "./error";
import { Buffer } from "./buffer";
import { exitProcess as exitWith } from "../process/args";

@cpp_native("ets_node::httpListen") function nativeListen(port: number, host: string): Result<TcpListener, string>;
@cpp_native("ets_node::listenerAddress") function nativeAddress(listener: TcpListener): string[];
@cpp_native("ets_node::peerAddress") function nativePeer(connection: TcpConnection): string[];
@cpp_native("ets_node::httpShutdown") function nativeShutdown(connection: TcpConnection): void;
@cpp_native("ets_node::httpPeerClosed") function nativePeerClosed(connection: TcpConnection): boolean;
@cpp_native("ets_node::httpDate") function nativeDate(): string;
@cpp_native("ets_node::fromHex") function nativeFromHex(text: string): number;
@cpp_native("ets_node::toHex") function nativeToHex(value: number): string;
@cpp_native("ets::closeTcp") function nativeCloseListener(listener: TcpListener): void;
@cpp_native("ets::closeTcp") function nativeClose(connection: TcpConnection): void;
@cpp_native("ets::acceptTcpUntil") function nativeAccept(listener: TcpListener, timeout: number, token: CancellationToken): Promise<Result<TcpConnection, string>>;
@cpp_native("ets::readTcpUntil") function nativeRead(connection: TcpConnection, bytes: number, timeout: number, token: CancellationToken): Promise<Result<string, string>>;
@cpp_native("ets::writeTcp") function nativeWrite(connection: TcpConnection, data: string): Promise<Result<number, string>>;

// Las cabeceras de una petición, en minúsculas: req.headers["content-type"]. req.headers.host lo
// traduce a eso compiler/modules/node-imports.ts.
export type IncomingHttpHeaders = Record<string, string>;
export type OutgoingHttpHeaders = Record<string, string | number>;
export interface RemoteSocket { remoteAddress: string; remotePort: number }

async function chunkOf(text: string): Promise<string> { return text; }
export class __Request {
  method: string; url: string; httpVersion: string; headers: IncomingHttpHeaders; readonly socket: RemoteSocket; complete: boolean = false;
  __body: string = ""; __dataHandlers: ((chunk: string) => void)[] = []; __endHandlers: (() => void)[] = [];
  constructor(method: string, url: string, httpVersion: string, headers: IncomingHttpHeaders, socket: RemoteSocket) { this.method = method; this.url = url; this.httpVersion = httpVersion; this.headers = headers; this.socket = socket; }
  setEncoding(encoding: "utf8" | "utf-8"): void { }
  // El cuerpo ya está leído cuando se llama al servidor: se entrega de una vez, después de él.
  // for await (const chunk of req): el cuerpo entero, de una vez.
  [Symbol.asyncIterator](): Promise<string>[] { if (this.__body == "") return []; return [chunkOf(this.__body)]; }
  on(event: "data", handler: (chunk: string) => void): void { if (this.complete) { if (this.__body != "") handler(this.__body); } else this.__dataHandlers.push(handler); }
  on(event: "end" | "close", handler: () => void): void { if (this.complete) handler(); else this.__endHandlers.push(handler); }
  on(event: "error", handler: (error: NodeError) => void): void { }
  __deliver(): void {
    this.complete = true; const data: ((chunk: string) => void)[] = this.__dataHandlers; const end: (() => void)[] = this.__endHandlers;
    if (this.__body != "") for (const handler of data) handler(this.__body); for (const handler of end) handler();
  }
}

export class __Response {
  statusCode: number = 200; statusMessage: string = ""; headersSent: boolean = false; writableEnded: boolean = false;
  __names: string[] = []; __values: string[] = []; __chunks: string[] = []; __chunked: boolean = false; __bodiless: boolean; __keepAlive: boolean; readonly __old: boolean; __finishHandlers: (() => void)[] = []; __wake: (() => void)[] = [];
  constructor(bodiless: boolean, keepAlive: boolean, old: boolean) { this.__bodiless = bodiless; this.__keepAlive = keepAlive; this.__old = old; }
  setHeader(name: string, value: string | number): void {
    if (this.headersSent) { printError("Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client"); return; }
    const text: string = typeof value === "string" ? value : `${value}`; const at: number = this.__find(name);
    if (at >= 0) { this.__names[at] = name; this.__values[at] = text; } else { this.__names.push(name); this.__values.push(text); }
  }
  getHeader(name: string): string | undefined { const at: number = this.__find(name); return at < 0 ? undefined : this.__values[at]; }
  hasHeader(name: string): boolean { return this.__find(name) >= 0; }
  removeHeader(name: string): void { const at: number = this.__find(name); if (at >= 0) { this.__names.splice(at, 1); this.__values.splice(at, 1); } }
  __find(name: string): number { const wanted: string = name.toLowerCase(); for (let at: number = 0; at < this.__names.length; at = at + 1) if (this.__names[at].toLowerCase() == wanted) return at; return -1; }
  // Fija la cabecera: como la longitud aún no se sabe, lo que siga va por trozos, como en Node.
  writeHead(status: number): void { this.statusCode = status; this.__head(-1); }
  writeHead(status: number, message: string): void { this.statusMessage = message; this.writeHead(status); }
  writeHead(status: number, headers: OutgoingHttpHeaders): void { for (const [name, value] of Object.entries(headers)) this.setHeader(name, value); this.writeHead(status); }
  writeHead(status: number, message: string, headers: OutgoingHttpHeaders): void { this.statusMessage = message; this.writeHead(status, headers); }
  // length: la del cuerpo, o -1 si no se sabe. Las mismas líneas y en el mismo orden que Node.
  __head(length: number): void {
    if (this.headersSent) return; const empty: boolean = this.statusCode == 204 || this.statusCode == 304 || this.statusCode < 200;
    const sized: boolean = this.__find("content-length") >= 0 || this.__find("transfer-encoding") >= 0; if (this.__old && !sized) this.__keepAlive = false;
    let lines: string[] = ["HTTP/1.1 " + `${this.statusCode}` + " " + __headerText(this.statusMessage == "" ? __statusText(this.statusCode) : this.statusMessage)];
    for (let at: number = 0; at < this.__names.length; at = at + 1) lines.push(__headerText(this.__names[at]) + ": " + __headerText(this.__values[at]));
    if (this.__find("date") < 0) lines.push("Date: " + nativeDate());
    const connection: string | undefined = this.getHeader("connection"); if (connection !== undefined) { if (connection.toLowerCase() == "close") this.__keepAlive = false; }
    else if (this.__keepAlive) { lines.push("Connection: keep-alive"); lines.push("Keep-Alive: timeout=5"); } else lines.push("Connection: close");
    if (!empty && !sized && !this.__bodiless && !this.__old) { if (length >= 0) lines.push("Content-Length: " + `${length}`); else { lines.push("Transfer-Encoding: chunked"); this.__chunked = true; } }
    if (empty) this.__bodiless = true; this.headersSent = true; this.__chunks.push(lines.join("\r\n") + "\r\n\r\n");
  }
  __send(text: string): void { if (this.__bodiless || text == "") return; this.__chunks.push(this.__chunked ? nativeToHex(text.length) + "\r\n" + text + "\r\n" : text); }
  __notify(): void { const wake: (() => void)[] = this.__wake; this.__wake = []; for (const go of wake) go(); }
  write(chunk: string): boolean { if (this.writableEnded) return false; this.__head(-1); this.__send(chunk); this.__notify(); return true; }
  write(chunk: Buffer): boolean { return this.write(chunk.__bytes); }
  end(chunk: string = ""): void { if (this.writableEnded) return; this.__head(chunk.length); this.__send(chunk); if (this.__chunked && !this.__bodiless) this.__chunks.push("0\r\n\r\n"); this.writableEnded = true; this.__notify(); }
  end(chunk: Buffer): void { this.end(chunk.__bytes); }
  on(event: "finish" | "close", handler: () => void): void { this.__finishHandlers.push(handler); }
}
// Un salto de línea en un valor permitiría añadir cabeceras: no se escribe.
export function __headerText(value: string): string { return value.split("\r").join("").split("\n").join(""); }

export type IncomingMessage = rc<__Request>;
export type ServerResponse = rc<__Response>;
export type RequestListener = (req: IncomingMessage, res: ServerResponse) => void;
export type AsyncRequestListener = (req: IncomingMessage, res: ServerResponse) => Promise<void>;
export interface AddressInfo { address: string; family: string; port: number }
export interface ListenOptions { port: number; host?: string }

// Lo que comparten todas las copias de un Server.
export class __ServerState {
  handlers: RequestListener[] = []; asyncHandlers: AsyncRequestListener[] = []; errorHandlers: ((error: NodeError) => void)[] = []; listenHandlers: (() => void)[] = []; closeHandlers: (() => void)[] = [];
  listener: TcpListener[] = []; stop: CancellationSource = createCancellation(); idle: rc<IdleConnection>[] = []; open: number = 0; closing: boolean = false;
  maxBodyBytes: number = 67108864;
  constructor() { }
}
export class IdleConnection { connection: TcpConnection; waiting: boolean = true; constructor(connection: TcpConnection) { this.connection = connection; } }
export class Server {
  __state: rc<__ServerState>;
  constructor(state: rc<__ServerState>) { this.__state = state; }
  __share(): Server { return new Server(this.__state); }
  get maxBodyBytes(): number { return this.__state.maxBodyBytes; }
  set maxBodyBytes(value: number) { this.__state.maxBodyBytes = value; }
  on(event: "request", handler: RequestListener): Server { this.__state.handlers.push(handler); return this.__share(); }
  on(event: "error", handler: (error: NodeError) => void): Server { this.__state.errorHandlers.push(handler); return this.__share(); }
  on(event: "listening", handler: () => void): Server { this.__state.listenHandlers.push(handler); return this.__share(); }
  on(event: "close", handler: () => void): Server { this.__state.closeHandlers.push(handler); return this.__share(); }
  listen(port: number): Server { startServer(this.__state, port, ""); return this.__share(); }
  listen(port: number, ready: () => void): Server { this.__state.listenHandlers.push(ready); startServer(this.__state, port, ""); return this.__share(); }
  listen(port: number, host: string): Server { startServer(this.__state, port, host); return this.__share(); }
  listen(port: number, host: string, ready: () => void): Server { this.__state.listenHandlers.push(ready); startServer(this.__state, port, host); return this.__share(); }
  listen(options: ListenOptions): Server { startServer(this.__state, options.port, options.host ?? ""); return this.__share(); }
  listen(options: ListenOptions, ready: () => void): Server { this.__state.listenHandlers.push(ready); startServer(this.__state, options.port, options.host ?? ""); return this.__share(); }
  // Deja de aceptar; las peticiones a medias terminan y las conexiones sin usar se cierran.
  close(): void { stopServer(this.__state); }
  close(done: () => void): void { this.__state.closeHandlers.push(done); stopServer(this.__state); }
  address(): AddressInfo { return listeningAddress(this.__state); }
}
function listeningAddress(state: rc<__ServerState>): AddressInfo { if (state.listener.length == 0) return { address: "", family: "", port: 0 }; const parts: string[] = nativeAddress(state.listener[0]); return { address: parts[0], family: parts[1], port: __toNumber(parts[2]) }; }
function startServer(state: rc<__ServerState>, port: number, host: string): void {
  const opened: Result<TcpListener, string> = nativeListen(port, host);
  if (opened.isOk()) { state.listener.push(opened.value()); acceptConnections(state, opened.value()); } else listenFailed(state, __nodeFailure(opened.error()));
}
// Sin nadie que escuche "error", el programa termina, como en Node.
async function listenFailed(state: rc<__ServerState>, error: NodeError): Promise<void> {
  await sleep(0); if (state.errorHandlers.length == 0) { printError("Uncaught " + error.toString()); exitWith(1); }
  const errors: ((error: NodeError) => void)[] = state.errorHandlers;
  state.handlers = []; state.asyncHandlers = []; state.errorHandlers = []; state.listenHandlers = []; state.closeHandlers = [];
  for (const handler of errors) handler(error);
}
async function acceptConnections(state: rc<__ServerState>, listener: TcpListener): Promise<void> {
  await sleep(0); for (const ready of state.listenHandlers) ready();
  while (!state.closing) {
    const next: Result<TcpConnection, string> = await nativeAccept(listener, 10000000000, cancellationToken(state.stop));
    if (next.isOk()) {
      if (state.closing) nativeClose(next.value());
      else { state.open = state.open + 1; serveConnection(state, next.value()); }
    } else if (!state.closing) await sleep(10);
  }
  nativeCloseListener(listener); closed(state);
}
function stopServer(state: rc<__ServerState>): void {
  if (state.closing) return; state.closing = true; cancel(state.stop); if (state.listener.length == 0) closed(state);
  for (const idle of state.idle) if (idle.waiting) nativeShutdown(idle.connection);
}
function closed(state: rc<__ServerState>): void {
  if (!state.closing || state.open > 0) return;
  const handlers: (() => void)[] = state.closeHandlers;
  state.handlers = []; state.asyncHandlers = []; state.errorHandlers = []; state.listenHandlers = []; state.closeHandlers = [];
  for (const handler of handlers) handler();
}

const headLimit: number = 65536;
function isValidHeaderName(name: string): boolean {
  if (name == "") return false;
  for (let i: number = 0; i < name.length; i = i + 1) {
    const c: number = name.charCodeAt(i);
    if (c <= 32 || c >= 127 || c == 58) return false;
  }
  return true;
}
class ParsedHead { method: string = ""; url: string = ""; version: string = ""; headers: IncomingHttpHeaders = new Map<string, string>(); valid: boolean = false; constructor() { } }
function parseHead(text: string): ParsedHead {
  let head: ParsedHead = new ParsedHead(); const lines: string[] = text.split("\r\n"); const first: string[] = lines[0].split(" ");
  if (first.length != 3 || first[0] == "" || first[1] == "" || !first[2].startsWith("HTTP/1.")) return head;
  head.method = first[0]; head.url = first[1]; head.version = first[2].slice(5);
  for (let at: number = 1; at < lines.length; at = at + 1) {
    const colon: number = lines[at].indexOf(":"); if (colon <= 0) return head;
    const rawName: string = lines[at].slice(0, colon);
    if (!isValidHeaderName(rawName)) return head;
    const name: string = rawName.toLowerCase(); const value: string = lines[at].slice(colon + 1).trim();
    const before: string | undefined = head.headers[name]; if (before === undefined) head.headers[name] = value; else if (name == "content-length" || name == "host" || name == "transfer-encoding") return head; else head.headers[name] = before + (name == "cookie" ? "; " : ", ") + value;
  }
  head.valid = true; return head;
}
async function refuse(connection: TcpConnection, status: number): Promise<void> { await nativeWrite(connection, "HTTP/1.1 " + `${status}` + " " + __statusText(status) + "\r\nConnection: close\r\n\r\n"); }
async function serveConnection(state: rc<__ServerState>, connection: TcpConnection): Promise<void> {
  const place: rc<IdleConnection> = new IdleConnection(connection); state.idle.push(place); const peer: string[] = nativePeer(connection); const stopped: CancellationToken = cancellationToken(state.stop);
  // Una petición que ya ha empezado se lee entera aunque se cierre el servidor.
  const token: CancellationToken = cancellationToken(createCancellation());
  let pending: string = ""; let alive: boolean = true;
  while (alive) {
    let end: number = pending.indexOf("\r\n\r\n");
    while (end < 0 && alive) {
      place.waiting = pending == ""; if (state.closing) { alive = false; break; }
      const more: Result<string, string> = await nativeRead(connection, 65536, 60000, stopped); if (!more.isOk() || more.value() == "") { alive = false; break; }
      pending = pending + more.value(); end = pending.indexOf("\r\n\r\n"); if (end < 0 && pending.length > headLimit) { await refuse(connection, 431); alive = false; }
    }
    if (!alive) break; place.waiting = false;
    const head: ParsedHead = parseHead(pending.slice(0, end)); pending = pending.slice(end + 4); if (!head.valid) { await refuse(connection, 400); break; }
    const lengthText: string | undefined = head.headers["content-length"]; const coding: string | undefined = head.headers["transfer-encoding"]; const wanted: string | undefined = head.headers["connection"]; const expects: string | undefined = head.headers["expect"];
    let body: string = ""; let broken: boolean = false; let tooLarge: boolean = false; const maxBody: number = state.maxBodyBytes; if (expects !== undefined) await nativeWrite(connection, "HTTP/1.1 100 Continue\r\n\r\n");
    if (coding !== undefined) {
      if (coding.toLowerCase() != "chunked" || lengthText !== undefined) { await refuse(connection, 400); break; }
      let parts: string[] = []; let totalSize: number = 0;
      while (true) {
        let line: number = pending.indexOf("\r\n"); while (line < 0 && pending.length < 4096) { const more: Result<string, string> = await nativeRead(connection, 65536, 60000, token); if (!more.isOk() || more.value() == "") break; pending = pending + more.value(); line = pending.indexOf("\r\n"); }
        if (line < 0) { broken = true; break; }
        const mark: string = pending.slice(0, line); const semi: number = mark.indexOf(";"); const size: number = nativeFromHex((semi < 0 ? mark : mark.slice(0, semi)).trim()); if (size < 0) { broken = true; break; }
        if (maxBody > 0 && (size > maxBody || totalSize + size > maxBody)) { tooLarge = true; break; }
        pending = pending.slice(line + 2);
        if (pending.length < size + 2) {
          let chunkParts: string[] = [pending]; let got: number = pending.length;
          while (got < size + 2) { const more: Result<string, string> = await nativeRead(connection, 65536, 60000, token); if (!more.isOk() || more.value() == "") { broken = true; break; } chunkParts.push(more.value()); got = got + more.value().length; }
          if (broken) break;
          pending = chunkParts.join("");
        }
        if (pending.slice(size, size + 2) != "\r\n") { broken = true; break; }
        parts.push(pending.slice(0, size)); totalSize = totalSize + size; pending = pending.slice(size + 2); if (size == 0) break;
      }
      body = parts.join("");
    } else if (lengthText !== undefined) {
      let length: number = lengthText == "" || lengthText.length > 12 ? -1 : 0; for (let at: number = 0; at < lengthText.length && length >= 0; at = at + 1) { const digit: number = lengthText.charCodeAt(at) - 48; length = digit < 0 || digit > 9 ? -1 : length * 10 + digit; }
      if (length < 0) { await refuse(connection, 400); break; }
      if (maxBody > 0 && length > maxBody) { await refuse(connection, 413); break; }
      let parts: string[] = [pending]; let got: number = pending.length;
      while (got < length) { const more: Result<string, string> = await nativeRead(connection, 65536, 60000, token); if (!more.isOk() || more.value() == "") { broken = true; break; } parts.push(more.value()); got = got + more.value().length; }
      const whole: string = parts.join(""); body = whole.slice(0, length); pending = whole.slice(length);
    }
    if (tooLarge) { await refuse(connection, 413); break; }
    if (broken) { await refuse(connection, 400); break; }
    const asked: string = wanted === undefined ? "" : wanted.toLowerCase(); const keep: boolean = head.version == "1.1" ? asked != "close" : asked == "keep-alive";
    const req: rc<__Request> = new __Request(head.method, head.url, head.version, head.headers, { remoteAddress: peer[0], remotePort: __toNumber(peer[2]) }); req.__body = body;
    const res: rc<__Response> = new __Response(head.method == "HEAD", keep && !state.closing, head.version != "1.1");
    for (const handler of state.handlers) handler(req, res); for (const handler of state.asyncHandlers) handler(req, res);
    // Los oyentes suelen capturar req y res: ya entregado, se sueltan para que el ciclo no los retenga.
    req.__deliver(); req.__dataHandlers = []; req.__endHandlers = []; let sent: boolean = true;
    while (true) {
      const output: string = res.__chunks.length > 0 ? res.__chunks.join("") : ""; res.__chunks = []; const over: boolean = res.writableEnded;
      if (output != "" && sent) { const written: Result<number, string> = await nativeWrite(connection, output); sent = written.isOk(); }
      if (over) break;
      if (res.__chunks.length == 0 && !res.writableEnded) {
        let aborted: boolean = false;
        // Como en Node, la respuesta puede tardar lo que haga falta: solo se deja si el cliente se va.
        await new Promise<void>((done) => {
          let settled: boolean = false; let watch: Timer[] = [];
          const release: (drop: boolean) => void = (drop: boolean): void => {
            if (settled) return; settled = true; aborted = drop;
            if (watch.length > 0) cancelTimer(watch[0]); done();
          };
          res.__wake.push((): void => { release(false); });
          watch.push(setInterval((): void => {
            if (!settled && nativePeerClosed(connection)) release(true);
          }, 50));
        });
        if (aborted) { res.writableEnded = true; sent = false; break; }
      }
    }
    for (const handler of res.__finishHandlers) handler(); res.__finishHandlers = []; res.__wake = []; alive = sent && res.__keepAlive && !state.closing;
  }
  nativeClose(connection); state.open = state.open - 1; const at: number = state.idle.indexOf(place); if (at >= 0) state.idle.splice(at, 1); if (state.closing) closed(state);
}

export function createServer(): Server { return new Server(new __ServerState()); }
export function createServer(handler: RequestListener): Server { const server: Server = new Server(new __ServerState()); server.__state.handlers.push(handler); return server; }
export function createServer(handler: AsyncRequestListener): Server { const server: Server = new Server(new __ServerState()); server.__state.asyncHandlers.push(handler); return server; }

export const METHODS: string[] = ["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "CONNECT", "TRACE"];
export function __statusText(status: number): string {
  switch (status) {
    case 100: return "Continue";
    case 101: return "Switching Protocols";
    case 200: return "OK";
    case 201: return "Created";
    case 202: return "Accepted";
    case 203: return "Non-Authoritative Information";
    case 204: return "No Content";
    case 205: return "Reset Content";
    case 206: return "Partial Content";
    case 300: return "Multiple Choices";
    case 301: return "Moved Permanently";
    case 302: return "Found";
    case 303: return "See Other";
    case 304: return "Not Modified";
    case 307: return "Temporary Redirect";
    case 308: return "Permanent Redirect";
    case 400: return "Bad Request";
    case 401: return "Unauthorized";
    case 402: return "Payment Required";
    case 403: return "Forbidden";
    case 404: return "Not Found";
    case 405: return "Method Not Allowed";
    case 406: return "Not Acceptable";
    case 407: return "Proxy Authentication Required";
    case 408: return "Request Timeout";
    case 409: return "Conflict";
    case 410: return "Gone";
    case 411: return "Length Required";
    case 412: return "Precondition Failed";
    case 413: return "Payload Too Large";
    case 414: return "URI Too Long";
    case 415: return "Unsupported Media Type";
    case 416: return "Range Not Satisfiable";
    case 417: return "Expectation Failed";
    case 418: return "I'm a Teapot";
    case 421: return "Misdirected Request";
    case 422: return "Unprocessable Entity";
    case 425: return "Too Early";
    case 426: return "Upgrade Required";
    case 428: return "Precondition Required";
    case 429: return "Too Many Requests";
    case 431: return "Request Header Fields Too Large";
    case 451: return "Unavailable For Legal Reasons";
    case 500: return "Internal Server Error";
    case 501: return "Not Implemented";
    case 502: return "Bad Gateway";
    case 503: return "Service Unavailable";
    case 504: return "Gateway Timeout";
    case 505: return "HTTP Version Not Supported";
    case 507: return "Insufficient Storage";
    case 511: return "Network Authentication Required";
    default: return "unknown";
  }
}
