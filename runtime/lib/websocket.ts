// Cliente WebSocket (RFC 6455) como librería del runtime, con promesas en vez de eventos:
//
//   import { connect } from "estatic:websocket";
//   const r = await connect("wss://example.com/ws", { headers: { Origin: "https://example.com" } });
//   const ws = r.value();                       // Result<WebSocket, Error>
//   await ws.send("hola");                      // sendBytes para un mensaje binario
//   const m = await ws.receive();               // Result<WebSocketMessage, Error>: { data, binary }
//   await ws.close();
//
// receive() contesta solo a los ping. Cuando la conexión acaba da un error, y closeCode()
// dice por qué (1006: se cortó sin despedirse). Se puede enviar mientras otra tarea espera
// en receive(), pero solo una tarea puede recibir. El servidor está en estatic:http.

@include("runtime/lib/websocket.hpp")
import { Error, BaseError } from "../prelude/error";
import { Socket, connectUntil } from "estatic:net";
import { TlsSocket, connect as connectTls } from "estatic:tls";
import { parseInt } from "estatic:number";
import { randomBytes, hash, toBase64, fromBytes } from "estatic:crypto";

@cpp_native("ets_websocket_lib::mask") function mask(data: string, key: string): string;
@cpp_native("ets_websocket_lib::noToken") function noToken(): CancellationToken;
@cpp_native("ets_websocket_lib::isUtf8") function isUtf8(data: string): boolean;

export interface WebSocketOptions {
  // Cabeceras de más para la petición (Origin, Authorization…).
  headers?: Record<string, string>;
  // Plazo en milisegundos para conectar (30 s).
  timeout?: number;
  // Tamaño máximo de un mensaje recibido, en bytes (64 MB).
  maxMessage?: number;
  // Como en estatic:tls.
  ca?: string;
  rejectUnauthorized?: boolean;
}
export interface WebSocketMessage { data: string; binary: boolean }

const forever: number = 10000000000;
const accept: string = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** El estado interno de un WebSocket: usa los métodos de WebSocket. */
export class WebSocketConnection {
  plain: Optional<Socket>;
  secure: Optional<TlsSocket>;
  // Lo recibido que aún no se ha entregado.
  input: string = "";
  // Tramas por escribir: las escribe una sola tarea, para que no se mezclen.
  output: string = "";
  writing: boolean = false;
  maxMessage: number = 0;
  // Los trozos de un mensaje partido en varias tramas.
  parts: string = "";
  partsBinary: boolean = false;
  partial: boolean = false;
  closeSent: boolean = false;
  finished: boolean = false;
  code: number = 0;
  reason: string = "";
  // En la declaración, un undefined impide usar connect() dentro de spawn() (E4204).
  constructor() { this.plain = undefined; this.secure = undefined; }
}

function failure<T>(text: string): Result<T, Error> { return resultErr<T, Error>(new BaseError(text)); }

async function readSome(c: rc<WebSocketConnection>, timeout: number): Promise<Result<string, Error>> {
  if (c.secure !== undefined) { const socket: TlsSocket = c.secure; return await socket.read(65536, timeout); }
  if (c.plain !== undefined) { const socket: Socket = c.plain; return await socket.readUntil(65536, timeout, noToken()); }
  return failure<string>("WebSocket cerrado");
}
async function writeAll(c: rc<WebSocketConnection>, data: string, timeout: number): Promise<Result<number, Error>> {
  if (c.secure !== undefined) { const socket: TlsSocket = c.secure; return await socket.write(data, timeout); }
  if (c.plain !== undefined) { const socket: Socket = c.plain; return await socket.writeUntil(data, timeout, noToken()); }
  return failure<number>("WebSocket cerrado");
}
// Corta la conexión y despierta a quien esté leyendo.
function drop(c: rc<WebSocketConnection>, code: number, reason: string): void {
  if (c.finished) return;
  c.finished = true;
  if (c.code == 0) { c.code = code; c.reason = reason; }
  if (c.secure !== undefined) c.secure.destroy();
  if (c.plain !== undefined) c.plain.destroy();
}

// Los tipos de trama (RFC 6455, 5.2).
const opText: number = 1;
const opBinary: number = 2;
const opClose: number = 8;
const opPing: number = 9;
const opPong: number = 10;

function frame(opcode: number, data: string): string {
  const size: number = data.length;
  let head: number[] = [128 + opcode];
  if (size < 126) head.push(128 + size);
  else if (size < 65536) { head.push(128 + 126); head.push(Math.floor(size / 256)); head.push(size % 256); }
  else {
    head.push(128 + 127);
    for (let k: number = 7; k >= 0; k--) head.push(Math.floor(size / 2 ** (8 * k)) % 256);
  }
  const key: string = randomBytes(4);
  return fromBytes(head) + key + mask(data, key);
}

async function transmit(c: rc<WebSocketConnection>, bytes: string): Promise<Result<boolean, Error>> {
  if (c.finished) return failure<boolean>("WebSocket cerrado");
  c.output = c.output + bytes;
  // Otra tarea está escribiendo: se llevará también esto.
  if (c.writing) return resultOk<boolean, Error>(true);
  c.writing = true;
  while (c.output.length > 0) {
    const next: string = c.output;
    c.output = "";
    const written = await writeAll(c, next, 60000);
    if (!written.isOk()) { c.writing = false; drop(c, 1006, written.error().message); return failure<boolean>(written.error().message); }
  }
  c.writing = false;
  return resultOk<boolean, Error>(true);
}

async function sendClose(c: rc<WebSocketConnection>, code: number, reason: string): Promise<void> {
  if (c.closeSent || c.finished) return;
  c.closeSent = true;
  await transmit(c, frame(opClose, code == 1005 ? "" : fromBytes([Math.floor(code / 256), code % 256]) + reason));
}

async function protocolError(c: rc<WebSocketConnection>, code: number, text: string): Promise<Result<WebSocketMessage, Error>> {
  await sendClose(c, code, text);
  drop(c, code, text);
  return failure<WebSocketMessage>("WebSocket: " + text);
}

async function receiveMessage(c: rc<WebSocketConnection>, timeout: number): Promise<Result<WebSocketMessage, Error>> {
  const limit: number = Date.now() + timeout;
  while (true) {
    // Una trama entera, si ya ha llegado.
    let need: number = 2;
    let size: number = 0;
    if (c.input.length >= 2) {
      size = c.input.charCodeAt(1) % 128;
      if (c.input.charCodeAt(1) >= 128) return await protocolError(c, 1002, "trama del servidor con máscara");
      if (size == 126) {
        need = 4;
        if (c.input.length >= 4) size = c.input.charCodeAt(2) * 256 + c.input.charCodeAt(3); else size = 0;
      } else if (size == 127) {
        need = 10;
        size = 0;
        if (c.input.length >= 10) for (let k: number = 2; k < 10; k++) size = size * 256 + c.input.charCodeAt(k);
      }
      if (size + c.parts.length > c.maxMessage) return await protocolError(c, 1009, "mensaje demasiado grande");
    }
    if (c.input.length < need || c.input.length < need + size) {
      if (c.finished) return failure<WebSocketMessage>("WebSocket cerrado");
      const left: number = limit - Date.now();
      if (left <= 0) return failure<WebSocketMessage>("WebSocket: plazo agotado");
      const more = await readSome(c, left);
      if (!more.isOk()) {
        // El texto es el de waitError (runtime/ets_net.hpp): la conexión sigue bien.
        if (more.error().message.endsWith("excedió el deadline")) return failure<WebSocketMessage>("WebSocket: plazo agotado");
        drop(c, 1006, more.error().message);
        return failure<WebSocketMessage>("WebSocket: " + more.error().message);
      }
      if (more.value().length == 0) { drop(c, 1006, "conexión cortada"); return failure<WebSocketMessage>("WebSocket: conexión cortada"); }
      c.input = c.input + more.value();
      continue;
    }
    const first: number = c.input.charCodeAt(0);
    const last: boolean = first >= 128;
    const opcode: number = first % 16;
    const data: string = c.input.substring(need, need + size);
    c.input = c.input.substring(need + size);
    if (Math.floor(first / 16) % 8 != 0) return await protocolError(c, 1002, "extensión sin negociar");
    if (opcode >= 8) {
      if (!last || size > 125) return await protocolError(c, 1002, "trama de control no válida");
      if (opcode == opPing) { await transmit(c, frame(opPong, data)); continue; }
      if (opcode == opPong) continue;
      if (opcode != opClose) return await protocolError(c, 1002, "trama desconocida");
      c.code = data.length >= 2 ? data.charCodeAt(0) * 256 + data.charCodeAt(1) : 1005;
      c.reason = data.length > 2 ? data.substring(2) : "";
      await sendClose(c, c.code, "");
      drop(c, c.code, c.reason);
      return failure<WebSocketMessage>("WebSocket cerrado por el servidor (" + c.code + (c.reason.length > 0 ? ": " + c.reason : "") + ")");
    }
    if (opcode > 2 || (opcode == 0) != c.partial) return await protocolError(c, 1002, "trama fuera de orden");
    if (opcode != 0) c.partsBinary = opcode == 2;
    if (!last) { c.partial = true; c.parts = c.parts + data; continue; }
    const whole: string = c.parts.length > 0 ? c.parts + data : data;
    c.parts = "";
    c.partial = false;
    if (!c.partsBinary && !isUtf8(whole)) return await protocolError(c, 1007, "texto que no es UTF-8");
    const message: WebSocketMessage = { data: whole, binary: c.partsBinary };
    return resultOk<WebSocketMessage, Error>(message);
  }
  return failure<WebSocketMessage>("WebSocket cerrado");
}

async function finish(c: rc<WebSocketConnection>, code: number, reason: string): Promise<void> {
  await sendClose(c, code, reason);
  drop(c, code, reason);
}

/** Una conexión abierta. Las copias son la misma conexión. */
export class WebSocket {
  connection: rc<WebSocketConnection>;
  constructor(connection: rc<WebSocketConnection>) { this.connection = connection; }
  send(text: string): Promise<Result<boolean, Error>> { return transmit(this.connection, frame(opText, text)); }
  sendBytes(data: string): Promise<Result<boolean, Error>> { return transmit(this.connection, frame(opBinary, data)); }
  /** Siguiente mensaje. Si se agota el plazo da error, pero la conexión sigue abierta. */
  receive(timeout: number = forever): Promise<Result<WebSocketMessage, Error>> { return receiveMessage(this.connection, timeout); }
  /** Se despide y corta. */
  close(code: number = 1000, reason: string = ""): Promise<void> { return finish(this.connection, code, reason); }
  /** Corta sin despedirse: quien espera en receive recibe un error. */
  destroy(): void { drop(this.connection, 1006, "conexión cortada"); }
  isOpen(): boolean { return !this.connection.finished; }
  /** 0 mientras está abierta. */
  closeCode(): number { return this.connection.code; }
  closeReason(): string { return this.connection.reason; }
}

class Address { secure: boolean = false; host: string = ""; port: number = 0; path: string = "/"; valid: boolean = false; }

function parseAddress(url: string): Address {
  let out: Address = new Address();
  out.secure = url.startsWith("wss://");
  if (!out.secure && !url.startsWith("ws://")) return out;
  const rest: string = url.substring(out.secure ? 6 : 5).split("#")[0];
  let end: number = rest.length;
  for (const mark of ["/", "?"]) { const at: number = rest.indexOf(mark); if (at >= 0 && at < end) end = at; }
  const place: string = rest.substring(0, end);
  out.path = rest.substring(end);
  if (!out.path.startsWith("/")) out.path = "/" + out.path;
  // IPv6 entre corchetes: [::1]:8080
  const bracket: number = place.indexOf("]");
  const colon: number = place.indexOf(":", bracket < 0 ? 0 : bracket);
  out.host = (colon < 0 ? place : place.substring(0, colon)).replaceAll("[", "").replaceAll("]", "");
  out.port = colon < 0 ? (out.secure ? 443 : 80) : parseInt(place.substring(colon + 1));
  out.valid = out.host.length > 0 && !out.host.includes("@") && out.port > 0 && !(url.includes(" ") || url.includes("\r") || url.includes("\n"));
  return out;
}

function headerValue(lines: string[], name: string): string {
  for (const line of lines) {
    const colon: number = line.indexOf(":");
    if (colon > 0 && line.substring(0, colon).trim().toLowerCase() == name) return line.substring(colon + 1).trim();
  }
  return "";
}

/** Abre un WebSocket (ws:// o wss://). */
export async function connect(url: string, options: WebSocketOptions = {}): Promise<Result<WebSocket, Error>> {
  const address: Address = parseAddress(url);
  if (!address.valid) return failure<WebSocket>("Dirección WebSocket no válida: " + url);
  const limit: number = Date.now() + (options.timeout ?? 30000);
  let c: rc<WebSocketConnection> = new WebSocketConnection();
  c.maxMessage = options.maxMessage ?? 67108864;
  if (address.secure) {
    const socket = await connectTls(address.port, address.host, { ca: options.ca, rejectUnauthorized: options.rejectUnauthorized, timeout: limit - Date.now() });
    if (!socket.isOk()) return failure<WebSocket>(socket.error().message);
    c.secure = socket.value();
  } else {
    const socket = await connectUntil(address.port, address.host, limit - Date.now());
    if (!socket.isOk()) return failure<WebSocket>(socket.error().message);
    c.plain = socket.value();
  }
  const key: string = toBase64(randomBytes(16));
  const usual: number = address.secure ? 443 : 80;
  const host: string = (address.host.includes(":") ? "[" + address.host + "]" : address.host) + (address.port == usual ? "" : ":" + address.port);
  let request: string = "GET " + address.path + " HTTP/1.1\r\nHost: " + host + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " + key + "\r\nSec-WebSocket-Version: 13\r\n";
  if (options.headers !== undefined) {
    const headers: Record<string, string> = options.headers;
    for (const name of Object.keys(headers)) {
      const value: string = headers[name] ?? "";
      if ((name + value).includes("\r") || (name + value).includes("\n")) { drop(c, 1006, ""); return failure<WebSocket>("Cabecera no válida: " + name); }
      request = request + name + ": " + value + "\r\n";
    }
  }
  const sent = await writeAll(c, request + "\r\n", limit - Date.now());
  if (!sent.isOk()) { drop(c, 1006, ""); return failure<WebSocket>(sent.error().message); }
  let answer: string = "";
  while (!answer.includes("\r\n\r\n")) {
    const more = await readSome(c, Math.max(0, limit - Date.now()));
    if (!more.isOk() || more.value().length == 0 || answer.length > 65536) { drop(c, 1006, ""); return failure<WebSocket>("El servidor no ha contestado al WebSocket" + (more.isOk() ? "" : ": " + more.error().message)); }
    answer = answer + more.value();
  }
  const end: number = answer.indexOf("\r\n\r\n");
  const lines: string[] = answer.substring(0, end).split("\r\n");
  c.input = answer.substring(end + 4);
  const status: string[] = lines[0].split(" ");
  if (status.length < 2 || status[1] != "101") { drop(c, 1006, ""); return failure<WebSocket>("El servidor no acepta el WebSocket: " + lines[0]); }
  if (headerValue(lines, "upgrade").toLowerCase() != "websocket" || headerValue(lines, "sec-websocket-accept") != toBase64(hash("sha1", key + accept))) {
    drop(c, 1006, "");
    return failure<WebSocket>("Respuesta WebSocket no válida");
  }
  return resultOk<WebSocket, Error>(new WebSocket(c));
}
