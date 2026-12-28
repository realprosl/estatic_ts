// node:tls con --node-imports y --exceptions: cliente TLSSocket sobre estatic:tls.

import { TlsSocket, TlsConnectOptions, connect as rawConnect } from "../tls";
import { Buffer } from "./buffer";
import { NodeError } from "./error";

export interface ConnectionOptions {
  port: number;
  host?: string;
  servername?: string;
  ca?: string;
  rejectUnauthorized?: boolean;
  timeout?: number;
}

export class __TlsClientState {
  socket: TlsSocket[] = [];
  connected: boolean = false;
  destroyed: boolean = false;
  pendingWrites: string[] = [];
  dataHandlers: ((chunk: string) => void)[] = [];
  endHandlers: (() => void)[] = [];
  closeHandlers: (() => void)[] = [];
  connectHandlers: (() => void)[] = [];
  errorHandlers: ((err: NodeError) => void)[] = [];
  constructor() {}
}

async function flushTlsWrites(state: rc<__TlsClientState>): Promise<void> {
  if (state.socket.length == 0 || state.destroyed) return;
  const sock: TlsSocket = state.socket[0];
  while (state.pendingWrites.length > 0 && !state.destroyed) {
    const batch: string = state.pendingWrites.join("");
    state.pendingWrites = [];
    await sock.write(batch);
  }
}

async function shutdownTls(state: rc<__TlsClientState>): Promise<void> {
  await flushTlsWrites(state);
  if (state.socket.length > 0 && !state.destroyed) state.socket[0].destroy();
}

async function pumpTls(state: rc<__TlsClientState>, sock: TlsSocket): Promise<void> {
  while (!state.destroyed) {
    const next: Result<string, Error> = await sock.read(65536);
    if (!next.isOk()) {
      if (!state.destroyed) {
        const err: NodeError = new NodeError(next.error().message);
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
    sock.end();
  }
  const ends: (() => void)[] = state.endHandlers;
  const closes: (() => void)[] = state.closeHandlers;
  state.dataHandlers = [];
  state.endHandlers = [];
  state.closeHandlers = [];
  state.connectHandlers = [];
  state.errorHandlers = [];
  for (const fn of ends) fn();
  for (const fn of closes) fn();
}

async function connectTls(state: rc<__TlsClientState>, port: number, host: string, opts: TlsConnectOptions): Promise<void> {
  const opened: Result<TlsSocket, Error> = await rawConnect(port, host, opts);
  if (!opened.isOk()) {
    const err: NodeError = new NodeError(opened.error().message);
    const errs: ((err: NodeError) => void)[] = state.errorHandlers;
    const closes: (() => void)[] = state.closeHandlers;
    state.dataHandlers = [];
    state.endHandlers = [];
    state.closeHandlers = [];
    state.connectHandlers = [];
    state.errorHandlers = [];
    for (const fn of errs) fn(err);
    for (const fn of closes) fn();
    return;
  }
  const inner: TlsSocket = opened.value();
  state.socket.push(inner);
  state.connected = true;
  const connects: (() => void)[] = state.connectHandlers;
  state.connectHandlers = [];
  for (const fn of connects) fn();
  await flushTlsWrites(state);
  await pumpTls(state, inner);
}

export class TLSSocket {
  readonly __state: rc<__TlsClientState>;

  constructor(state?: rc<__TlsClientState>) {
    this.__state = state !== undefined ? state : new __TlsClientState();
  }

  on(event: "data", handler: (chunk: string) => void): TLSSocket { this.__state.dataHandlers.push(handler); return this; }
  on(event: "end", handler: () => void): TLSSocket { this.__state.endHandlers.push(handler); return this; }
  on(event: "close", handler: () => void): TLSSocket { this.__state.closeHandlers.push(handler); return this; }
  on(event: "secureConnect", handler: () => void): TLSSocket {
    if (this.__state.connected) handler();
    else this.__state.connectHandlers.push(handler);
    return this;
  }
  on(event: "error", handler: (err: NodeError) => void): TLSSocket { this.__state.errorHandlers.push(handler); return this; }

  write(data: string): boolean {
    if (this.__state.destroyed) return false;
    this.__state.pendingWrites.push(data);
    if (this.__state.connected) flushTlsWrites(this.__state);
    return true;
  }

  write(data: Buffer): boolean { return this.write(data.__bytes); }

  end(data: string = ""): void {
    if (data != "") this.write(data);
    shutdownTls(this.__state);
  }

  destroy(): void {
    if (this.__state.destroyed) return;
    this.__state.destroyed = true;
    if (this.__state.socket.length > 0) this.__state.socket[0].destroy();
  }
}

export function connect(options: ConnectionOptions, onSecureConnect?: () => void): TLSSocket {
  const sock: TLSSocket = new TLSSocket();
  if (onSecureConnect !== undefined) sock.on("secureConnect", onSecureConnect);
  const host: string = options.host ?? "127.0.0.1";
  const opts: TlsConnectOptions = {
    ca: options.ca,
    servername: options.servername,
    rejectUnauthorized: options.rejectUnauthorized,
    timeout: options.timeout,
  };
  connectTls(sock.__state, options.port, host, opts);
  return sock;
}
