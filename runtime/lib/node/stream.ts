// node:stream: Readable, Writable, PassThrough, Transform y soporte async iterator.

import { Buffer } from "./buffer";
import { NodeError } from "./error";
export { ReadableStream, WritableStream, TransformStream } from "../stream";

export class __ReadableState {
  chunks: string[] = [];
  head: number = 0;
  ended: boolean = false;
  destroyed: boolean = false;
  dataHandlers: ((chunk: string) => void)[] = [];
  endHandlers: (() => void)[] = [];
  closeHandlers: (() => void)[] = [];
  errorHandlers: ((err: NodeError) => void)[] = [];
  waiters: (() => void)[] = [];
  constructor() {}
}

function wakeReadable(state: rc<__ReadableState>): void {
  const list: (() => void)[] = state.waiters;
  state.waiters = [];
  for (const fn of list) fn();
}

function flushReadable(state: rc<__ReadableState>): void {
  if (state.dataHandlers.length > 0) {
    while (state.head < state.chunks.length) {
      const chunk: string = state.chunks[state.head];
      state.head = state.head + 1;
      const handlers: ((chunk: string) => void)[] = state.dataHandlers;
      for (const fn of handlers) fn(chunk);
    }
    state.chunks = [];
    state.head = 0;
  }
  if (state.ended && state.head >= state.chunks.length) {
    const ends: (() => void)[] = state.endHandlers;
    const closes: (() => void)[] = state.closeHandlers;
    state.endHandlers = [];
    state.closeHandlers = [];
    state.dataHandlers = [];
    for (const fn of ends) fn();
    for (const fn of closes) fn();
  }
  wakeReadable(state);
}

async function* iterateReadable(state: rc<__ReadableState>): AsyncGenerator<string> {
  while (true) {
    while (state.head < state.chunks.length) {
      const chunk: string = state.chunks[state.head];
      state.head = state.head + 1;
      if (state.head >= 64 && state.head * 2 >= state.chunks.length) {
        state.chunks = state.chunks.slice(state.head);
        state.head = 0;
      }
      yield chunk;
    }
    if (state.ended || state.destroyed) break;
    await new Promise<void>((resolve) => {
      state.waiters.push((): void => { resolve(); });
    });
  }
}

export class Readable {
  readonly __state: rc<__ReadableState>;

  constructor() {
    this.__state = new __ReadableState();
  }

  static from(chunks: string[]): Readable {
    const stream: Readable = new Readable();
    for (const c of chunks) stream.__state.chunks.push(c);
    stream.__state.ended = true;
    return stream;
  }

  static from(chunks: Buffer[]): Readable {
    const stream: Readable = new Readable();
    for (const c of chunks) stream.__state.chunks.push(c.__bytes);
    stream.__state.ended = true;
    return stream;
  }

  push(chunk: string | null): boolean {
    if (this.__state.destroyed || this.__state.ended) return false;
    if (chunk === null) {
      this.__state.ended = true;
      flushReadable(this.__state);
      return false;
    }
    this.__state.chunks.push(chunk);
    flushReadable(this.__state);
    return true;
  }

  push(chunk: Buffer): boolean {
    return this.push(chunk.__bytes);
  }

  on(event: "data", handler: (chunk: string) => void): Readable {
    this.__state.dataHandlers.push(handler);
    flushReadable(this.__state);
    return this;
  }

  on(event: "end", handler: () => void): Readable {
    if (this.__state.ended && this.__state.head >= this.__state.chunks.length) {
      handler();
    } else {
      this.__state.endHandlers.push(handler);
    }
    return this;
  }

  on(event: "close", handler: () => void): Readable {
    if (this.__state.destroyed || (this.__state.ended && this.__state.head >= this.__state.chunks.length)) {
      handler();
    } else {
      this.__state.closeHandlers.push(handler);
    }
    return this;
  }

  on(event: "error", handler: (err: NodeError) => void): Readable {
    this.__state.errorHandlers.push(handler);
    return this;
  }

  pipe(destination: Writable): Writable {
    this.on("data", (chunk: string): void => { destination.write(chunk); });
    this.on("end", (): void => { destination.end(); });
    return destination;
  }

  destroy(): void {
    if (this.__state.destroyed) return;
    this.__state.destroyed = true;
    this.__state.ended = true;
    this.__state.chunks = [];
    this.__state.head = 0;
    flushReadable(this.__state);
  }

  [Symbol.asyncIterator](): AsyncGenerator<string> {
    return iterateReadable(this.__state);
  }
}

export interface WritableOptions {
  write?: (chunk: string) => void;
  final?: () => void;
}

export class __WritableNodeState {
  writableEnded: boolean = false;
  writableFinished: boolean = false;
  writeFn: ((chunk: string) => void)[] = [];
  finalFn: (() => void)[] = [];
  finishHandlers: (() => void)[] = [];
  closeHandlers: (() => void)[] = [];
  constructor() {}
}

export class Writable {
  readonly __state: rc<__WritableNodeState>;

  constructor(options?: WritableOptions) {
    this.__state = new __WritableNodeState();
    if (options !== undefined) {
      if (options.write !== undefined) this.__state.writeFn.push(options.write);
      if (options.final !== undefined) this.__state.finalFn.push(options.final);
    }
  }

  get writableEnded(): boolean { return this.__state.writableEnded; }
  get writableFinished(): boolean { return this.__state.writableFinished; }

  write(chunk: string): boolean {
    if (this.__state.writableEnded) return false;
    const writers: ((chunk: string) => void)[] = this.__state.writeFn;
    for (const fn of writers) fn(chunk);
    return true;
  }

  write(chunk: Buffer): boolean {
    return this.write(chunk.__bytes);
  }

  end(chunk: string = ""): void {
    if (this.__state.writableEnded) return;
    if (chunk != "") this.write(chunk);
    this.__state.writableEnded = true;
    const finals: (() => void)[] = this.__state.finalFn;
    const finishes: (() => void)[] = this.__state.finishHandlers;
    const closes: (() => void)[] = this.__state.closeHandlers;
    this.__state.finishHandlers = [];
    this.__state.closeHandlers = [];
    this.__state.writeFn = [];
    this.__state.finalFn = [];
    for (const fn of finals) fn();
    this.__state.writableFinished = true;
    for (const fn of finishes) fn();
    for (const fn of closes) fn();
  }

  end(chunk: Buffer): void {
    this.end(chunk.__bytes);
  }

  on(event: "finish", handler: () => void): Writable {
    if (this.__state.writableFinished) handler();
    else this.__state.finishHandlers.push(handler);
    return this;
  }

  on(event: "close", handler: () => void): Writable {
    if (this.__state.writableFinished) handler();
    else this.__state.closeHandlers.push(handler);
    return this;
  }
}

export interface TransformOptions {
  transform?: (chunk: string, push: (out: string) => void) => void;
  flush?: (push: (out: string) => void) => void;
}

export class Transform {
  readonly __readable: Readable;
  readonly __writable: Writable;

  constructor(options?: TransformOptions) {
    const r: Readable = new Readable();
    const push: (out: string) => void = (out: string): void => { r.push(out); };
    const hasTransform: boolean = options !== undefined && options.transform !== undefined;
    const hasFlush: boolean = options !== undefined && options.flush !== undefined;
    const tf: (chunk: string, p: (out: string) => void) => void = hasTransform
      ? options!.transform!
      : (chunk: string, p: (out: string) => void): void => { p(chunk); };
    const fl: (p: (out: string) => void) => void = hasFlush
      ? options!.flush!
      : (p: (out: string) => void): void => {};

    const w: Writable = new Writable({
      write: (chunk: string): void => { tf(chunk, push); },
      final: (): void => { fl(push); r.push(null); },
    });
    this.__readable = r;
    this.__writable = w;
  }

  write(chunk: string): boolean { return this.__writable.write(chunk); }
  write(chunk: Buffer): boolean { return this.__writable.write(chunk); }
  end(chunk: string = ""): void { this.__writable.end(chunk); }
  on(event: "data", handler: (chunk: string) => void): Transform { this.__readable.on("data", handler); return this; }
  on(event: "end", handler: () => void): Transform { this.__readable.on("end", handler); return this; }
  on(event: "finish", handler: () => void): Transform { this.__writable.on("finish", handler); return this; }
  pipe(destination: Writable): Writable { return this.__readable.pipe(destination); }
  [Symbol.asyncIterator](): AsyncGenerator<string> { return this.__readable[Symbol.asyncIterator](); }
}

export class PassThrough {
  readonly __inner: Transform;

  constructor() {
    this.__inner = new Transform();
  }

  write(chunk: string): boolean { return this.__inner.write(chunk); }
  write(chunk: Buffer): boolean { return this.__inner.write(chunk); }
  end(chunk: string = ""): void { this.__inner.end(chunk); }
  on(event: "data", handler: (chunk: string) => void): PassThrough { this.__inner.on("data", handler); return this; }
  on(event: "end", handler: () => void): PassThrough { this.__inner.on("end", handler); return this; }
  on(event: "finish", handler: () => void): PassThrough { this.__inner.on("finish", handler); return this; }
  pipe(destination: Writable): Writable { return this.__inner.pipe(destination); }
  [Symbol.asyncIterator](): AsyncGenerator<string> { return this.__inner[Symbol.asyncIterator](); }
}

export function pipeline(source: Readable, destination: Writable, done?: (err: NodeError | null) => void): void {
  source.pipe(destination);
  if (done !== undefined) {
    destination.on("finish", (): void => { done(null); });
  }
}
