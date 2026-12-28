// node:net con --node-imports y --exceptions: Socket, Server TCP sobre libuv e isIP/isIPv4/isIPv6.

@include("runtime/lib/net.hpp")
@include("runtime/lib/node/http.hpp")
import { AddressInfo } from "./http";
import { Buffer } from "./buffer";
import { NodeError, __nodeFailure, __toNumber } from "./error";

export { AddressInfo };

@cpp_native("ets_node::httpListen")
function nativeListen(port: number, host: string): Result<TcpListener, string>;
@cpp_native("ets_node::listenerAddress")
function nativeAddress(listener: TcpListener): string[];
@cpp_native("ets_node::peerAddress")
function nativePeer(connection: TcpConnection): string[];
@cpp_native("ets_net_lib::connect")
function nativeConnect(port: number, host: string): Promise<Result<TcpConnection, string>>;
@cpp_native("ets::acceptTcpUntil")
function nativeAccept(listener: TcpListener, timeout: number, token: CancellationToken): Promise<Result<TcpConnection, string>>;
@cpp_native("ets::readTcpUntil")
function nativeRead(connection: TcpConnection, bytes: number, timeout: number, token: CancellationToken): Promise<Result<string, string>>;
@cpp_native("ets::writeTcp")
function nativeWrite(connection: TcpConnection, data: string): Promise<Result<number, string>>;
@cpp_native("ets_net_lib::shutdown")
function nativeShutdown(connection: TcpConnection): void;
@cpp_native("ets_net_lib::closeConnection")
function nativeCloseConnection(connection: TcpConnection): void;
@cpp_native("ets_net_lib::closeListener")
function nativeCloseListener(listener: TcpListener): void;

export interface ConnectOptions {
  port: number;
  host?: string;
}

export class __SocketState {
  connection: TcpConnection[] = [];
  stop: CancellationSource = createCancellation();
  connected: boolean = false;
  destroyed: boolean = false;
  remoteAddress: string = "";
  remotePort: number = 0;
  pendingWrites: string[] = [];
  dataHandlers: ((chunk: string) => void)[] = [];
  endHandlers: (() => void)[] = [];
  closeHandlers: ((hadError: boolean) => void)[] = [];
  connectHandlers: (() => void)[] = [];
  errorHandlers: ((err: NodeError) => void)[] = [];
  constructor() {}
}

function clearSocketHandlers(state: rc<__SocketState>): void {
  state.dataHandlers = [];
  state.endHandlers = [];
  state.closeHandlers = [];
  state.connectHandlers = [];
  state.errorHandlers = [];
}

async function pumpSocket(state: rc<__SocketState>, connection: TcpConnection): Promise<void> {
  const token: CancellationToken = cancellationToken(state.stop);
  let hadError: boolean = false;
  while (!state.destroyed) {
    const next: Result<string, string> = await nativeRead(connection, 65536, 10000000000, token);
    if (!next.isOk()) {
      if (!state.destroyed) {
        hadError = true;
        const err: NodeError = __nodeFailure(next.error());
        const errs: ((err: NodeError) => void)[] = state.errorHandlers;
        for (const fn of errs) fn(err);
      }
      break;
    }
    const chunk: string = next.value();
    if (chunk == "") break;
    const dataFns: ((chunk: string) => void)[] = state.dataHandlers;
    for (const fn of dataFns) fn(chunk);
  }
  if (!state.destroyed) {
    state.destroyed = true;
    nativeCloseConnection(connection);
  }
  const ends: (() => void)[] = state.endHandlers;
  const closes: ((hadError: boolean) => void)[] = state.closeHandlers;
  clearSocketHandlers(state);
  for (const fn of ends) fn();
  for (const fn of closes) fn(hadError);
}

async function flushPendingWrites(state: rc<__SocketState>): Promise<void> {
  if (state.connection.length == 0 || state.destroyed) return;
  const conn: TcpConnection = state.connection[0];
  while (state.pendingWrites.length > 0 && !state.destroyed) {
    const batch: string = state.pendingWrites.join("");
    state.pendingWrites = [];
    await nativeWrite(conn, batch);
  }
}

async function shutdownSocket(state: rc<__SocketState>): Promise<void> {
  await flushPendingWrites(state);
  if (state.connection.length > 0 && !state.destroyed) {
    nativeShutdown(state.connection[0]);
  }
}

export class Socket {
  readonly __state: rc<__SocketState>;

  constructor(state?: rc<__SocketState>) {
    this.__state = state !== undefined ? state : new __SocketState();
  }

  get remoteAddress(): string { return this.__state.remoteAddress; }
  get remotePort(): number { return this.__state.remotePort; }
  get destroyed(): boolean { return this.__state.destroyed; }

  on(event: "data", handler: (chunk: string) => void): Socket { this.__state.dataHandlers.push(handler); return this; }
  on(event: "end", handler: () => void): Socket { this.__state.endHandlers.push(handler); return this; }
  on(event: "connect", handler: () => void): Socket {
    if (this.__state.connected) handler();
    else this.__state.connectHandlers.push(handler);
    return this;
  }
  on(event: "close", handler: (hadError: boolean) => void): Socket { this.__state.closeHandlers.push(handler); return this; }
  on(event: "error", handler: (err: NodeError) => void): Socket { this.__state.errorHandlers.push(handler); return this; }

  write(data: string): boolean {
    if (this.__state.destroyed) return false;
    this.__state.pendingWrites.push(data);
    if (this.__state.connected) flushPendingWrites(this.__state);
    return true;
  }

  write(data: Buffer): boolean {
    return this.write(data.__bytes);
  }

  end(data: string = ""): void {
    if (data != "") this.write(data);
    shutdownSocket(this.__state);
  }

  destroy(): void {
    if (this.__state.destroyed) return;
    this.__state.destroyed = true;
    cancel(this.__state.stop);
    if (this.__state.connection.length > 0) {
      nativeShutdown(this.__state.connection[0]);
      nativeCloseConnection(this.__state.connection[0]);
    }
  }
}

export class __NetServerState {
  listener: TcpListener[] = [];
  stop: CancellationSource = createCancellation();
  closing: boolean = false;
  connectionHandlers: ((socket: Socket) => void)[] = [];
  listenHandlers: (() => void)[] = [];
  closeHandlers: (() => void)[] = [];
  errorHandlers: ((err: NodeError) => void)[] = [];
  constructor() {}
}

async function acceptLoop(state: rc<__NetServerState>, listener: TcpListener): Promise<void> {
  await sleep(0);
  const listeners: (() => void)[] = state.listenHandlers;
  for (const fn of listeners) fn();
  const token: CancellationToken = cancellationToken(state.stop);
  while (!state.closing) {
    const next: Result<TcpConnection, string> = await nativeAccept(listener, 10000000000, token);
    if (next.isOk()) {
      if (state.closing) {
        nativeCloseConnection(next.value());
      } else {
        const sockState: rc<__SocketState> = new __SocketState();
        const conn: TcpConnection = next.value();
        sockState.connection.push(conn);
        sockState.connected = true;
        const peer: string[] = nativePeer(conn);
        sockState.remoteAddress = peer[0];
        sockState.remotePort = __toNumber(peer[2]);
        const sock: Socket = new Socket(sockState);
        const connHandlers: ((socket: Socket) => void)[] = state.connectionHandlers;
        for (const fn of connHandlers) fn(sock);
        pumpSocket(sockState, conn);
      }
    } else if (!state.closing) {
      await sleep(10);
    }
  }
  nativeCloseListener(listener);
  const closers: (() => void)[] = state.closeHandlers;
  state.connectionHandlers = [];
  state.listenHandlers = [];
  state.closeHandlers = [];
  state.errorHandlers = [];
  for (const fn of closers) fn();
}

export class Server {
  readonly __state: rc<__NetServerState>;

  constructor(state?: rc<__NetServerState>) {
    this.__state = state !== undefined ? state : new __NetServerState();
  }

  on(event: "connection", handler: (socket: Socket) => void): Server { this.__state.connectionHandlers.push(handler); return this; }
  on(event: "listening", handler: () => void): Server { this.__state.listenHandlers.push(handler); return this; }
  on(event: "close", handler: () => void): Server { this.__state.closeHandlers.push(handler); return this; }
  on(event: "error", handler: (err: NodeError) => void): Server { this.__state.errorHandlers.push(handler); return this; }

  listen(port: number, host: string = "127.0.0.1", callback?: () => void): Server {
    if (callback !== undefined) this.__state.listenHandlers.push(callback);
    const opened: Result<TcpListener, string> = nativeListen(port, host);
    if (opened.isOk()) {
      this.__state.listener.push(opened.value());
      acceptLoop(this.__state, opened.value());
    } else {
      const err: NodeError = __nodeFailure(opened.error());
      const errs: ((err: NodeError) => void)[] = this.__state.errorHandlers;
      for (const fn of errs) fn(err);
    }
    return this;
  }

  listen(port: number, callback: () => void): Server {
    return this.listen(port, "127.0.0.1", callback);
  }

  address(): AddressInfo {
    if (this.__state.listener.length == 0) return { address: "", family: "", port: 0 };
    const parts: string[] = nativeAddress(this.__state.listener[0]);
    return { address: parts[0], family: parts[1], port: __toNumber(parts[2]) };
  }

  close(callback?: () => void): void {
    if (callback !== undefined) this.__state.closeHandlers.push(callback);
    if (this.__state.closing) return;
    this.__state.closing = true;
    cancel(this.__state.stop);
  }
}

export function createServer(handler?: (socket: Socket) => void): Server {
  const server: Server = new Server();
  if (handler !== undefined) server.on("connection", handler);
  return server;
}

async function connectSocket(state: rc<__SocketState>, port: number, host: string): Promise<void> {
  const opened: Result<TcpConnection, string> = await nativeConnect(port, host);
  if (!opened.isOk()) {
    const err: NodeError = __nodeFailure(opened.error());
    const errs: ((err: NodeError) => void)[] = state.errorHandlers;
    const closes: ((hadError: boolean) => void)[] = state.closeHandlers;
    clearSocketHandlers(state);
    for (const fn of errs) fn(err);
    for (const fn of closes) fn(true);
    return;
  }
  const conn: TcpConnection = opened.value();
  state.connection.push(conn);
  state.connected = true;
  state.remoteAddress = host;
  state.remotePort = port;
  const connects: (() => void)[] = state.connectHandlers;
  state.connectHandlers = [];
  for (const fn of connects) fn();
  await flushPendingWrites(state);
  await pumpSocket(state, conn);
}

function startConnect(state: rc<__SocketState>, port: number, host: string): void {
  connectSocket(state, port, host);
}

export function connect(port: number, host: string = "127.0.0.1", onConnect?: () => void): Socket {
  const sock: Socket = new Socket();
  if (onConnect !== undefined) sock.on("connect", onConnect);
  startConnect(sock.__state, port, host);
  return sock;
}

export function connect(options: ConnectOptions, onConnect?: () => void): Socket {
  return connect(options.port, options.host ?? "127.0.0.1", onConnect);
}

export { connect as createConnection };

export function isIPv4(input: string): boolean {
  const parts: string[] = input.split(".");
  if (parts.length != 4) return false;
  for (const part of parts) {
    if (part.length == 0 || part.length > 3) return false;
    if (part.length > 1 && part.charAt(0) == "0") return false;
    let val: number = 0;
    for (let i: number = 0; i < part.length; i = i + 1) {
      const d: number = part.charCodeAt(i) - 48;
      if (d < 0 || d > 9) return false;
      val = val * 10 + d;
    }
    if (val > 255) return false;
  }
  return true;
}

export function isIPv6(input: string): boolean {
  if (!input.includes(":") || input.includes(":::")) return false;
  const halves: string[] = input.split("::");
  if (halves.length > 2) return false;
  let groups: number = 0;
  for (const half of halves) {
    if (half == "") continue;
    for (const g of half.split(":")) {
      if (g.length == 0 || g.length > 4) return false;
      for (let i: number = 0; i < g.length; i = i + 1) {
        const c: string = g.charAt(i);
        const hex: boolean = (c >= "0" && c <= "9") || (c >= "a" && c <= "f") || (c >= "A" && c <= "F");
        if (!hex) return false;
      }
      groups = groups + 1;
    }
  }
  return halves.length == 2 ? groups < 8 : groups == 8;
}

export function isIP(input: string): number {
  if (isIPv4(input)) return 4;
  if (isIPv6(input)) return 6;
  return 0;
}
