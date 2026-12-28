// Global WebSocket estilo Node 22 / WHATWG sobre estatic:websocket.

import { connect as wsConnect, WebSocket as RawWebSocket, WebSocketMessage } from "../websocket";
import { Buffer } from "./buffer";

export interface MessageEvent {
  data: string;
}

export interface CloseEvent {
  code: number;
  reason: string;
  wasClean: boolean;
}

export class __WsState {
  readyState: number = 0; // 0=CONNECTING, 1=OPEN, 2=CLOSING, 3=CLOSED
  socket: RawWebSocket[] = [];
  openHandlers: (() => void)[] = [];
  messageHandlers: ((ev: MessageEvent) => void)[] = [];
  closeHandlers: ((ev: CloseEvent) => void)[] = [];
  errorHandlers: ((err: Error) => void)[] = [];
  constructor() {}
}

async function driveWebSocket(state: rc<__WsState>, url: string): Promise<void> {
  const res: Result<RawWebSocket, Error> = await wsConnect(url);
  if (!res.isOk()) {
    state.readyState = 3;
    const errs: ((err: Error) => void)[] = state.errorHandlers;
    const closes: ((ev: CloseEvent) => void)[] = state.closeHandlers;
    state.openHandlers = [];
    state.messageHandlers = [];
    state.closeHandlers = [];
    state.errorHandlers = [];
    for (const fn of errs) fn(res.error());
    for (const fn of closes) fn({ code: 1006, reason: res.error().message, wasClean: false });
    return;
  }
  const sock: RawWebSocket = res.value();
  state.socket.push(sock);
  state.readyState = 1;
  const opens: (() => void)[] = state.openHandlers;
  state.openHandlers = [];
  for (const fn of opens) fn();

  while (state.readyState == 1) {
    const msg: Result<WebSocketMessage, Error> = await sock.receive();
    if (!msg.isOk()) break;
    const ev: MessageEvent = { data: msg.value().data };
    const handlers: ((ev: MessageEvent) => void)[] = state.messageHandlers;
    for (const fn of handlers) fn(ev);
  }
  state.readyState = 3;
  const closes: ((ev: CloseEvent) => void)[] = state.closeHandlers;
  state.openHandlers = [];
  state.messageHandlers = [];
  state.closeHandlers = [];
  state.errorHandlers = [];
  for (const fn of closes) fn({ code: sock.closeCode(), reason: sock.closeReason(), wasClean: sock.closeCode() == 1000 });
}

async function sendTextAsync(sock: RawWebSocket, data: string): Promise<void> {
  await sock.send(data);
}

async function sendBytesAsync(sock: RawWebSocket, data: string): Promise<void> {
  await sock.sendBytes(data);
}

async function closeWsAsync(sock: RawWebSocket, code: number, reason: string): Promise<void> {
  await sock.close(code, reason);
}

export class WebSocket {
  static readonly CONNECTING: number = 0;
  static readonly OPEN: number = 1;
  static readonly CLOSING: number = 2;
  static readonly CLOSED: number = 3;

  readonly url: string;
  readonly __state: rc<__WsState>;

  constructor(url: string) {
    this.url = url;
    this.__state = new __WsState();
    driveWebSocket(this.__state, url);
  }

  get readyState(): number { return this.__state.readyState; }

  addEventListener(event: "open", handler: () => void): void {
    if (this.__state.readyState == 1) handler();
    else this.__state.openHandlers.push(handler);
  }
  addEventListener(event: "message", handler: (ev: MessageEvent) => void): void {
    this.__state.messageHandlers.push(handler);
  }
  addEventListener(event: "close", handler: (ev: CloseEvent) => void): void {
    this.__state.closeHandlers.push(handler);
  }
  addEventListener(event: "error", handler: (err: Error) => void): void {
    this.__state.errorHandlers.push(handler);
  }

  send(data: string): void {
    if (this.__state.readyState != 1 || this.__state.socket.length == 0) return;
    sendTextAsync(this.__state.socket[0], data);
  }

  send(data: Buffer): void {
    if (this.__state.readyState != 1 || this.__state.socket.length == 0) return;
    sendBytesAsync(this.__state.socket[0], data.__bytes);
  }

  close(code: number = 1000, reason: string = ""): void {
    if (this.__state.readyState >= 2) return;
    this.__state.readyState = 2;
    if (this.__state.socket.length > 0) {
      closeWsAsync(this.__state.socket[0], code, reason);
    }
  }
}
