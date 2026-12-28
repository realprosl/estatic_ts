// Streams web (ReadableStream, WritableStream, TransformStream) como librería del runtime:
//
//   import { ReadableStream, WritableStream, TransformStream } from "estatic:stream";
//   const rs = ReadableStream.from<string>(["hola ", "mundo"]);
//   for await (const chunk of rs) print(chunk);
//
// Cola con índice de cabeza (dequeue O(1) amortizado) y limpieza automática al cerrar.

export interface StreamReadResult<T> {
  value: T | undefined;
  done: boolean;
}

export class __QueueState<T> {
  items: T[] = [];
  head: number = 0;
  closed: boolean = false;
  errored: boolean = false;
  errorMessage: string = "";
  locked: boolean = false;
  waiters: (() => void)[] = [];
  constructor() {}
}

function wakeAll<T>(state: rc<__QueueState<T>>): void {
  const list: (() => void)[] = state.waiters;
  state.waiters = [];
  for (const wake of list) wake();
}

function enqueueItem<T>(state: rc<__QueueState<T>>, chunk: T): void {
  if (state.closed || state.errored) return;
  state.items.push(chunk);
  wakeAll<T>(state);
}

function closeQueue<T>(state: rc<__QueueState<T>>): void {
  if (state.closed) return;
  state.closed = true;
  wakeAll<T>(state);
}

function errorQueue<T>(state: rc<__QueueState<T>>, message: string): void {
  state.errored = true;
  state.errorMessage = message;
  state.closed = true;
  wakeAll<T>(state);
}

async function waitForData<T>(state: rc<__QueueState<T>>): Promise<void> {
  if (state.head < state.items.length || state.closed || state.errored) return;
  await new Promise<void>((resolve) => {
    state.waiters.push((): void => { resolve(); });
  });
}

function dequeueItem<T>(state: rc<__QueueState<T>>): T {
  const item: T = state.items[state.head];
  state.head = state.head + 1;
  // Compacta solo cuando la mitad del buffer ya se consumió (O(1) amortizado).
  if (state.head >= 64 && state.head * 2 >= state.items.length) {
    state.items = state.items.slice(state.head);
    state.head = 0;
  } else if (state.head == state.items.length) {
    state.items = [];
    state.head = 0;
  }
  return item;
}

export class ReadableStreamDefaultController<T> {
  readonly __state: rc<__QueueState<T>>;

  constructor(state: rc<__QueueState<T>>) {
    this.__state = state;
  }

  enqueue(chunk: T): void {
    enqueueItem<T>(this.__state, chunk);
  }

  close(): void {
    closeQueue<T>(this.__state);
  }

  error(message: string): void {
    errorQueue<T>(this.__state, message);
  }
}

export interface UnderlyingSource<T> {
  start?: (controller: rc<ReadableStreamDefaultController<T>>) => void;
  cancel?: (reason?: string) => void;
}

async function readQueue<T>(state: rc<__QueueState<T>>): Promise<StreamReadResult<T>> {
  while (state.head >= state.items.length && !state.closed && !state.errored) {
    await waitForData<T>(state);
  }
  if (state.head < state.items.length) {
    return { value: dequeueItem<T>(state), done: false };
  }
  return { value: undefined, done: true };
}

async function cancelQueue<T>(state: rc<__QueueState<T>>): Promise<void> {
  state.items = [];
  state.head = 0;
  closeQueue<T>(state);
}

async function writeToSink<T>(state: rc<__WritableState<T>>, chunk: T): Promise<void> {
  if (state.closed) return;
  const writers: ((chunk: T) => void)[] = state.onWrite;
  for (const fn of writers) fn(chunk);
}

async function closeSink<T>(state: rc<__WritableState<T>>): Promise<void> {
  if (state.closed) return;
  state.closed = true;
  const closers: (() => void)[] = state.onClose;
  state.onWrite = [];
  state.onClose = [];
  state.onAbort = [];
  for (const fn of closers) fn();
}

async function abortSink<T>(state: rc<__WritableState<T>>, reason?: string): Promise<void> {
  if (state.closed) return;
  state.closed = true;
  const aborters: ((reason?: string) => void)[] = state.onAbort;
  state.onWrite = [];
  state.onClose = [];
  state.onAbort = [];
  for (const fn of aborters) fn(reason);
}

async function pipeStates<T>(src: rc<__QueueState<T>>, dst: rc<__WritableState<T>>): Promise<void> {
  src.locked = true;
  dst.locked = true;
  while (true) {
    const step: StreamReadResult<T> = await readQueue<T>(src);
    if (step.done) break;
    if (step.value !== undefined) await writeToSink<T>(dst, step.value);
  }
  await closeSink<T>(dst);
  src.locked = false;
  dst.locked = false;
}

async function* iterateQueue<T>(state: rc<__QueueState<T>>): AsyncGenerator<T> {
  state.locked = true;
  while (true) {
    const step: StreamReadResult<T> = await readQueue<T>(state);
    if (step.done) break;
    if (step.value !== undefined) yield step.value;
  }
  state.locked = false;
}

export class ReadableStreamDefaultReader<T> {
  readonly __state: rc<__QueueState<T>>;

  constructor(state: rc<__QueueState<T>>) {
    this.__state = state;
  }

  read(): Promise<StreamReadResult<T>> {
    return readQueue<T>(this.__state);
  }

  cancel(reason?: string): Promise<void> {
    return cancelQueue<T>(this.__state);
  }

  releaseLock(): void {
    this.__state.locked = false;
  }
}

export class ReadableStream<T> {
  readonly __state: rc<__QueueState<T>>;

  constructor(source?: UnderlyingSource<T>) {
    this.__state = new __QueueState<T>();
    if (source !== undefined && source.start !== undefined) {
      source.start(new ReadableStreamDefaultController<T>(this.__state));
    }
  }

  static from<T>(items: T[]): ReadableStream<T> {
    const stream: ReadableStream<T> = new ReadableStream<T>();
    for (const item of items) stream.__state.items.push(item);
    stream.__state.closed = true;
    return stream;
  }

  get locked(): boolean {
    return this.__state.locked;
  }

  getReader(): ReadableStreamDefaultReader<T> {
    this.__state.locked = true;
    return new ReadableStreamDefaultReader<T>(this.__state);
  }

  cancel(reason?: string): Promise<void> {
    return cancelQueue<T>(this.__state);
  }

  pipeTo(destination: WritableStream<T>): Promise<void> {
    return pipeStates<T>(this.__state, destination.__state);
  }

  pipeThrough<O>(transform: TransformStream<T, O>): ReadableStream<O> {
    pipeStates<T>(this.__state, transform.writable.__state);
    return transform.readable;
  }

  [Symbol.asyncIterator](): AsyncGenerator<T> {
    return iterateQueue<T>(this.__state);
  }
}

export interface UnderlyingSink<T> {
  write?: (chunk: T) => void;
  close?: () => void;
  abort?: (reason?: string) => void;
}

export class __WritableState<T> {
  onWrite: ((chunk: T) => void)[];
  onClose: (() => void)[];
  onAbort: ((reason?: string) => void)[];
  closed: boolean = false;
  locked: boolean = false;
  constructor() {
    this.onWrite = [];
    this.onClose = [];
    this.onAbort = [];
  }
}

export class WritableStreamDefaultWriter<T> {
  readonly __state: rc<__WritableState<T>>;

  constructor(state: rc<__WritableState<T>>) {
    this.__state = state;
  }

  write(chunk: T): Promise<void> {
    return writeToSink<T>(this.__state, chunk);
  }

  close(): Promise<void> {
    return closeSink<T>(this.__state);
  }

  abort(reason?: string): Promise<void> {
    return abortSink<T>(this.__state, reason);
  }

  releaseLock(): void {
    this.__state.locked = false;
  }
}

export class WritableStream<T> {
  readonly __state: rc<__WritableState<T>>;

  constructor(sink?: UnderlyingSink<T>) {
    this.__state = new __WritableState<T>();
    if (sink !== undefined) {
      if (sink.write !== undefined) this.__state.onWrite.push(sink.write);
      if (sink.close !== undefined) this.__state.onClose.push(sink.close);
      if (sink.abort !== undefined) this.__state.onAbort.push(sink.abort);
    }
  }

  get locked(): boolean {
    return this.__state.locked;
  }

  getWriter(): WritableStreamDefaultWriter<T> {
    this.__state.locked = true;
    return new WritableStreamDefaultWriter<T>(this.__state);
  }

  close(): Promise<void> {
    return closeSink<T>(this.__state);
  }

  abort(reason?: string): Promise<void> {
    return abortSink<T>(this.__state, reason);
  }
}

export class TransformStreamDefaultController<O> {
  readonly __state: rc<__QueueState<O>>;

  constructor(state: rc<__QueueState<O>>) {
    this.__state = state;
  }

  enqueue(chunk: O): void {
    enqueueItem<O>(this.__state, chunk);
  }

  terminate(): void {
    closeQueue<O>(this.__state);
  }
}

export interface Transformer<I, O> {
  transform?: (chunk: I, controller: rc<TransformStreamDefaultController<O>>) => void;
  flush?: (controller: rc<TransformStreamDefaultController<O>>) => void;
}

export class TransformStream<I, O> {
  readonly readable: ReadableStream<O>;
  readonly writable: WritableStream<I>;

  constructor(transformer?: Transformer<I, O>) {
    const outStream: ReadableStream<O> = new ReadableStream<O>();
    const outState: rc<__QueueState<O>> = outStream.__state;
    const ctrl: rc<TransformStreamDefaultController<O>> = new TransformStreamDefaultController<O>(outState);

    const hasTransform: boolean = transformer !== undefined && transformer.transform !== undefined;
    const hasFlush: boolean = transformer !== undefined && transformer.flush !== undefined;
    const transformFn: (chunk: I, controller: rc<TransformStreamDefaultController<O>>) => void = hasTransform
      ? transformer!.transform!
      : (chunk: I, c: rc<TransformStreamDefaultController<O>>): void => {};
    const flushFn: (controller: rc<TransformStreamDefaultController<O>>) => void = hasFlush
      ? transformer!.flush!
      : (c: rc<TransformStreamDefaultController<O>>): void => {};

    const inStream: WritableStream<I> = new WritableStream<I>({
      write: (chunk: I): void => {
        if (hasTransform) transformFn(chunk, ctrl);
      },
      close: (): void => {
        if (hasFlush) flushFn(ctrl);
        closeQueue<O>(outState);
      },
      abort: (reason?: string): void => {
        errorQueue<O>(outState, reason ?? "aborted");
      },
    });
    this.readable = outStream;
    this.writable = inStream;
  }
}
