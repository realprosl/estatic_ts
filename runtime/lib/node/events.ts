// node:events con --node-imports y --exceptions. Cada oyente dice el tipo de lo que recibe:
// e.on("dato", (n: number) => …). emit comprueba que lo que pasa encaja, y si no termina el programa.
// Un EventEmitter copiado es el mismo: el estado se comparte.
@include("runtime/lib/node/events.hpp")
import { NodeError } from "./error";
@cpp_native("ets_node::eventListener") function nativeListener<F>(fn: F): () => void;
@cpp_native("ets_node::emitEvent") function nativeEmit(event: constRef<string>, runs: constRef<(() => void)[]>): void;
@cpp_native("ets_node::emitEvent") function nativeEmit1<A>(event: constRef<string>, runs: constRef<(() => void)[]>, a: A): void;
@cpp_native("ets_node::emitEvent") function nativeEmit2<A, B>(event: constRef<string>, runs: constRef<(() => void)[]>, a: A, b: B): void;
@cpp_native("ets_node::emitEvent") function nativeEmit3<A, B, C>(event: constRef<string>, runs: constRef<(() => void)[]>, a: A, b: B, c: C): void;
@cpp_native("ets_node::emitEvent") function nativeEmit4<A, B, C, D>(event: constRef<string>, runs: constRef<(() => void)[]>, a: A, b: B, c: C, d: D): void;
@cpp_native("ets_node::unhandledError") function nativeUnhandled<A>(value: A): string;

export class __Listener {
  run: () => void; once: boolean; id: number;
  constructor(run: () => void, once: boolean, id: number) { this.run = run; this.once = once; this.id = id; }
}
export class __RunList { list: (() => void)[] = []; }
export class __EventBucket {
  items: __Listener[] = [];
  runs: rc<__RunList> = new __RunList();
  hasOnce: boolean = false;
}
export class __EmitterState { byEvent: Map<string, rc<__EventBucket>> = new Map<string, rc<__EventBucket>>(); }
let identities: number = 0;
// La identidad de una función guardada en una constante: con ella, off sabe cuál quitar.
export function __identity(): number { identities = identities + 1; return identities; }
function failure(message: string): NodeError { const error: NodeError = new NodeError(message); error.code = "ERR_UNHANDLED_ERROR"; return error; }

export class EventEmitter {
  readonly __state: rc<__EmitterState>;
  constructor() { this.__state = new __EmitterState(); }
  __rebuild(bucket: rc<__EventBucket>): void {
    const next: rc<__RunList> = new __RunList();
    for (const item of bucket.items) next.list.push(item.run);
    bucket.runs = next;
  }
  __add(event: string, run: () => void, once: boolean, id: number, first: boolean): void {
    const added: __Listener = new __Listener(run, once, id);
    const existing: rc<__EventBucket> | undefined = this.__state.byEvent.get(event);
    const bucket: rc<__EventBucket> = existing !== undefined ? existing : new __EventBucket();
    if (existing === undefined) this.__state.byEvent.set(event, bucket);
    if (first) bucket.items.unshift(added); else bucket.items.push(added);
    if (once) bucket.hasOnce = true;
    this.__rebuild(bucket);
  }
  // Instantánea O(1) de los oyentes sin copiar cuando no hay `once`; si los hay, los retira antes de ejecutar.
  __take(event: string): rc<__RunList> | undefined {
    const bucket: rc<__EventBucket> | undefined = this.__state.byEvent.get(event);
    if (bucket === undefined) return undefined;
    const snapshot: rc<__RunList> = bucket.runs;
    if (bucket.hasOnce) {
      let kept: __Listener[] = [];
      for (const item of bucket.items) if (!item.once) kept.push(item);
      if (kept.length == 0) {
        this.__state.byEvent.delete(event);
      } else {
        bucket.items = kept;
        bucket.hasOnce = false;
        this.__rebuild(bucket);
      }
    }
    return snapshot;
  }
  on<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), false, id, false); return this; }
  addListener<F>(event: string, fn: F, id: number = 0): EventEmitter { return this.on<F>(event, fn, id); }
  once<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), true, id, false); return this; }
  prependListener<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), false, id, true); return this; }
  prependOnceListener<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), true, id, true); return this; }
  // Quita la última vez que se añadió esa función.
  off<F>(event: string, fn: F, id: number): EventEmitter {
    const bucket: rc<__EventBucket> | undefined = this.__state.byEvent.get(event);
    if (bucket === undefined) return this;
    let found: number = -1;
    for (let at: number = 0; at < bucket.items.length; at = at + 1) if (bucket.items[at].id == id) found = at;
    if (found >= 0) {
      bucket.items.splice(found, 1);
      if (bucket.items.length == 0) {
        this.__state.byEvent.delete(event);
      } else {
        let hasOnce: boolean = false;
        for (const item of bucket.items) if (item.once) hasOnce = true;
        bucket.hasOnce = hasOnce;
        this.__rebuild(bucket);
      }
    }
    return this;
  }
  removeListener<F>(event: string, fn: F, id: number): EventEmitter { return this.off<F>(event, fn, id); }
  removeAllListeners(event?: string): EventEmitter {
    if (event !== undefined) this.__state.byEvent.delete(event);
    else this.__state.byEvent.clear();
    return this;
  }
  listenerCount(event: string): number {
    const bucket: rc<__EventBucket> | undefined = this.__state.byEvent.get(event);
    return bucket === undefined ? 0 : bucket.items.length;
  }
  listeners(event: string): (() => void)[] {
    const bucket: rc<__EventBucket> | undefined = this.__state.byEvent.get(event);
    if (bucket === undefined) return [];
    let copy: (() => void)[] = [];
    for (const run of bucket.runs.list) copy.push(run);
    return copy;
  }
  eventNames(): string[] {
    let names: string[] = [];
    for (const name of this.__state.byEvent.keys()) names.push(name);
    return names;
  }
  setMaxListeners(n: number): EventEmitter { return this; }
  emit(event: string): boolean { const runs: rc<__RunList> | undefined = this.__take(event); if (runs === undefined) { if (event == "error") throw failure("Unhandled error. (undefined)"); return false; } nativeEmit(event, runs.list); return true; }
  emit<A>(event: string, a: A): boolean { const runs: rc<__RunList> | undefined = this.__take(event); if (runs === undefined) { if (event == "error") throw failure(nativeUnhandled<A>(a)); return false; } nativeEmit1<A>(event, runs.list, a); return true; }
  emit<A, B>(event: string, a: A, b: B): boolean { const runs: rc<__RunList> | undefined = this.__take(event); if (runs === undefined) { if (event == "error") throw failure(nativeUnhandled<A>(a)); return false; } nativeEmit2<A, B>(event, runs.list, a, b); return true; }
  emit<A, B, C>(event: string, a: A, b: B, c: C): boolean { const runs: rc<__RunList> | undefined = this.__take(event); if (runs === undefined) { if (event == "error") throw failure(nativeUnhandled<A>(a)); return false; } nativeEmit3<A, B, C>(event, runs.list, a, b, c); return true; }
  emit<A, B, C, D>(event: string, a: A, b: B, c: C, d: D): boolean { const runs: rc<__RunList> | undefined = this.__take(event); if (runs === undefined) { if (event == "error") throw failure(nativeUnhandled<A>(a)); return false; } nativeEmit4<A, B, C, D>(event, runs.list, a, b, c, d); return true; }
}

/** Espera a que `emitter` emita `event` una vez (útil con async/await). */
export function once<T>(emitter: EventEmitter, event: string): Promise<T[]> {
  return new Promise<T[]>((resolve) => {
    emitter.once(event, (value: T): void => { resolve([value]); });
  });
}

