// Event, CustomEvent y EventTarget (WHATWG / Node) como librería del runtime:
//
//   import { Event, CustomEvent, EventTarget } from "estatic:events";
//   const target = new EventTarget();
//   target.addEventListener("ping", (ev: Event) => print(ev.type));
//   target.dispatchEvent(new Event("ping"));
//
// Búsqueda O(1) por nombre de evento y liberación limpia de oyentes `once` o con `AbortSignal`.

import { now } from "./perf";
import { AbortSignal } from "./async";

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
  defaultPrevented: boolean = false;
  stopped: boolean = false;
  stoppedImmediate: boolean = false;
  constructor() {}
}

export class Event {
  readonly type: string;
  readonly bubbles: boolean;
  readonly cancelable: boolean;
  readonly composed: boolean;
  readonly timeStamp: number;
  readonly __flags: rc<__EventFlags>;

  constructor(type: string, init?: EventInit) {
    this.type = type;
    this.bubbles = init !== undefined && init.bubbles === true;
    this.cancelable = init !== undefined && init.cancelable === true;
    this.composed = init !== undefined && init.composed === true;
    this.timeStamp = now();
    this.__flags = new __EventFlags();
  }

  get defaultPrevented(): boolean {
    return this.__flags.defaultPrevented;
  }

  get cancelBubble(): boolean {
    return this.__flags.stopped;
  }

  set cancelBubble(value: boolean) {
    if (value) this.__flags.stopped = true;
  }

  preventDefault(): void {
    if (this.cancelable) this.__flags.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.__flags.stopped = true;
  }

  stopImmediatePropagation(): void {
    this.__flags.stopped = true;
    this.__flags.stoppedImmediate = true;
  }
}

export interface CustomEventInit<T> {
  detail: T;
  bubbles?: boolean;
  cancelable?: boolean;
  composed?: boolean;
}

export class CustomEvent<T> {
  readonly type: string;
  readonly detail: T;
  readonly bubbles: boolean;
  readonly cancelable: boolean;
  readonly composed: boolean;
  readonly timeStamp: number;
  readonly __flags: rc<__EventFlags>;

  constructor(type: string, init: CustomEventInit<T>) {
    this.type = type;
    this.detail = init.detail;
    this.bubbles = init.bubbles === true;
    this.cancelable = init.cancelable === true;
    this.composed = init.composed === true;
    this.timeStamp = now();
    this.__flags = new __EventFlags();
  }

  get defaultPrevented(): boolean {
    return this.__flags.defaultPrevented;
  }

  preventDefault(): void {
    if (this.cancelable) this.__flags.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.__flags.stopped = true;
  }

  stopImmediatePropagation(): void {
    this.__flags.stopped = true;
    this.__flags.stoppedImmediate = true;
  }
}

export class __TargetListener {
  id: number;
  fn: (event: Event) => void;
  once: boolean;

  constructor(id: number, fn: (event: Event) => void, once: boolean) {
    this.id = id;
    this.fn = fn;
    this.once = once;
  }
}

export class __TargetBucket {
  items: __TargetListener[] = [];
  constructor() {}
}

export class __TargetState {
  buckets: Map<string, rc<__TargetBucket>> = new Map<string, rc<__TargetBucket>>();
  nextId: number = 1;
  constructor() {}
}

function removeById(state: rc<__TargetState>, type: string, id: number): void {
  const bucket: rc<__TargetBucket> | undefined = state.buckets.get(type);
  if (bucket === undefined) return;
  const kept: __TargetListener[] = [];
  for (const item of bucket.items) {
    if (item.id != id) kept.push(item);
  }
  if (kept.length == 0) {
    state.buckets.delete(type);
  } else {
    bucket.items = kept;
  }
}

function bindSignalCleanup(state: rc<__TargetState>, type: string, id: number, signal: AbortSignal): void {
  signal.onAbort((): void => {
    removeById(state, type, id);
  });
}

export class EventTarget {
  readonly __state: rc<__TargetState>;

  constructor() {
    this.__state = new __TargetState();
  }

  /** Registra un oyente; devuelve un identificador para removeListenerById si se desea quitar. */
  addEventListener(type: string, listener: (event: Event) => void, options?: AddEventListenerOptions): number {
    const signal: AbortSignal | undefined = options !== undefined ? options.signal : undefined;
    if (signal !== undefined && signal.aborted) return 0;

    const once: boolean = options !== undefined && options.once === true;
    const id: number = this.__state.nextId;
    this.__state.nextId = id + 1;

    const existing: rc<__TargetBucket> | undefined = this.__state.buckets.get(type);
    const bucket: rc<__TargetBucket> = existing !== undefined ? existing : new __TargetBucket();
    if (existing === undefined) this.__state.buckets.set(type, bucket);
    bucket.items.push(new __TargetListener(id, listener, once));

    if (signal !== undefined) {
      bindSignalCleanup(this.__state, type, id, signal);
    }
    return id;
  }

  removeEventListener(type: string, id: number): void {
    removeById(this.__state, type, id);
  }

  dispatchEvent(event: Event): boolean {
    const bucket: rc<__TargetBucket> | undefined = this.__state.buckets.get(event.type);
    if (bucket === undefined || bucket.items.length == 0) return !event.defaultPrevented;

    const snapshot: __TargetListener[] = bucket.items.slice(0);
    const kept: __TargetListener[] = [];
    for (const item of bucket.items) {
      if (!item.once) kept.push(item);
    }
    if (kept.length == 0) {
      this.__state.buckets.delete(event.type);
    } else {
      bucket.items = kept;
    }

    for (const item of snapshot) {
      if (event.__flags.stoppedImmediate) break;
      item.fn(event);
    }
    return !event.defaultPrevented;
  }
}
