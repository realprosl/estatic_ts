// node:events con --node-imports y --exceptions. Cada oyente dice el tipo de lo que recibe:
// e.on("dato", (n: number) => …). emit comprueba que lo que pasa encaja, y si no termina el programa.
// Un EventEmitter copiado es el mismo: el estado se comparte.
@include("runtime/lib/node/events.hpp")
import { NodeError } from "./error";
@cpp_native("ets_node::eventListener") function nativeListener<F>(fn: F): () => void;
@cpp_native("ets_node::emitEvent") function nativeEmit(event: string, runs: (() => void)[]): void;
@cpp_native("ets_node::emitEvent") function nativeEmit1<A>(event: string, runs: (() => void)[], a: A): void;
@cpp_native("ets_node::emitEvent") function nativeEmit2<A, B>(event: string, runs: (() => void)[], a: A, b: B): void;
@cpp_native("ets_node::emitEvent") function nativeEmit3<A, B, C>(event: string, runs: (() => void)[], a: A, b: B, c: C): void;
@cpp_native("ets_node::emitEvent") function nativeEmit4<A, B, C, D>(event: string, runs: (() => void)[], a: A, b: B, c: C, d: D): void;
@cpp_native("ets_node::unhandledError") function nativeUnhandled<A>(value: A): string;

export class __Listener {
  event: string; run: () => void; once: boolean; id: number;
  constructor(event: string, run: () => void, once: boolean, id: number) { this.event = event; this.run = run; this.once = once; this.id = id; }
}
export class __EmitterState { list: __Listener[] = []; }
let identities: number = 0;
// La identidad de una función guardada en una constante: con ella, off sabe cuál quitar.
export function __identity(): number { identities = identities + 1; return identities; }
function failure(message: string): NodeError { const error: NodeError = new NodeError(message); error.code = "ERR_UNHANDLED_ERROR"; return error; }

export class EventEmitter {
  readonly __state: rc<__EmitterState>;
  constructor() { this.__state = new __EmitterState(); }
  __add(event: string, run: () => void, once: boolean, id: number, first: boolean): void { const added: __Listener = new __Listener(event, run, once, id); if (first) this.__state.list.unshift(added); else this.__state.list.push(added); }
  // Los oyentes de un evento, sin los de once, que ya no vuelven a sonar.
  __taken(event: string): (() => void)[] {
    let runs: (() => void)[] = []; let kept: __Listener[] = []; let used: boolean = false;
    for (const item of this.__state.list) { if (item.event == event) runs.push(item.run); if (item.event == event && item.once) used = true; else kept.push(item); }
    if (used) this.__state.list = kept; return runs;
  }
  on<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), false, id, false); return this; }
  addListener<F>(event: string, fn: F, id: number = 0): EventEmitter { return this.on<F>(event, fn, id); }
  once<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), true, id, false); return this; }
  prependListener<F>(event: string, fn: F, id: number = 0): EventEmitter { this.__add(event, nativeListener<F>(fn), false, id, true); return this; }
  // Quita la última vez que se añadió esa función.
  off<F>(event: string, fn: F, id: number): EventEmitter {
    let found: number = -1; for (let at: number = 0; at < this.__state.list.length; at = at + 1) if (this.__state.list[at].event == event && this.__state.list[at].id == id) found = at;
    if (found >= 0) this.__state.list.splice(found, 1); return this;
  }
  removeListener<F>(event: string, fn: F, id: number): EventEmitter { return this.off<F>(event, fn, id); }
  removeAllListeners(event?: string): EventEmitter { let kept: __Listener[] = []; if (event !== undefined) for (const item of this.__state.list) if (item.event != event) kept.push(item); this.__state.list = kept; return this; }
  listenerCount(event: string): number { let count: number = 0; for (const item of this.__state.list) if (item.event == event) count = count + 1; return count; }
  eventNames(): string[] { let names: string[] = []; for (const item of this.__state.list) if (!names.includes(item.event)) names.push(item.event); return names; }
  setMaxListeners(n: number): EventEmitter { return this; }
  emit(event: string): boolean { const runs: (() => void)[] = this.__taken(event); if (runs.length == 0 && event == "error") throw failure("Unhandled error. (undefined)"); nativeEmit(event, runs); return runs.length > 0; }
  emit<A>(event: string, a: A): boolean { const runs: (() => void)[] = this.__taken(event); if (runs.length == 0 && event == "error") throw failure(nativeUnhandled<A>(a)); nativeEmit1<A>(event, runs, a); return runs.length > 0; }
  emit<A, B>(event: string, a: A, b: B): boolean { const runs: (() => void)[] = this.__taken(event); if (runs.length == 0 && event == "error") throw failure(nativeUnhandled<A>(a)); nativeEmit2<A, B>(event, runs, a, b); return runs.length > 0; }
  emit<A, B, C>(event: string, a: A, b: B, c: C): boolean { const runs: (() => void)[] = this.__taken(event); nativeEmit3<A, B, C>(event, runs, a, b, c); return runs.length > 0; }
  emit<A, B, C, D>(event: string, a: A, b: B, c: C, d: D): boolean { const runs: (() => void)[] = this.__taken(event); nativeEmit4<A, B, C, D>(event, runs, a, b, c, d); return runs.length > 0; }
}
