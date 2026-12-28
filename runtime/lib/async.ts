// Plazos, reintentos y cancelación cooperativa (AbortController / AbortSignal):
//
//   import { timeout, retry, AbortController, AbortSignal } from "estatic:async";
//   const ac = new AbortController();
//   ac.signal.addEventListener("abort", () => print("cancelado:", ac.signal.reason));
//   ac.abort("timeout");
//
// AbortSignal se conecta a CancellationSource / CancellationToken del runtime,
// así las operaciones nativas (red, fetch) pueden cancelarse sin fugas.

async function afterDelay<T>(ms: number, value: T): Promise<T> {
  await sleep(ms);
  return value;
}

// Espera a `task`; si no termina en `ms` milisegundos, devuelve `sentinel`.
export async function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T> {
  return await Promise.race([move(task), afterDelay<T>(ms, sentinel)]);
}

// Llama a `factory` hasta `times` veces, esperando `delayMs` entre intentos,
// mientras el resultado sea `sentinel`.
export async function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T> {
  for (let attempt: number = 0; attempt < times; attempt = attempt + 1) {
    const result: T = await factory();
    if (result != sentinel) return result;
    if (attempt < times - 1) await sleep(delayMs);
  }
  return sentinel;
}

export class __AbortListener {
  id: number;
  fn: () => void;
  constructor(id: number, fn: () => void) {
    this.id = id;
    this.fn = fn;
  }
}

export class __AbortState {
  aborted: boolean = false;
  reason: string = "";
  source: CancellationSource = createCancellation();
  listeners: __AbortListener[] = [];
  nextId: number = 1;
  timers: Timer[] = [];
  constructor() {}
}

function triggerAbort(state: rc<__AbortState>, reason: string): void {
  if (state.aborted) return;
  state.aborted = true;
  state.reason = reason == "" ? "AbortError: This operation was aborted" : reason;
  cancel(state.source);
  for (const t of state.timers) cancelTimer(t);
  state.timers = [];
  // Suelta los oyentes antes de ejecutarlos para evitar ciclos y reentradas.
  const pending: __AbortListener[] = state.listeners;
  state.listeners = [];
  for (const item of pending) item.fn();
}

export function __startTimeout(callback: () => void, ms: number): Timer {
  return setTimeout(callback, ms);
}

export function __startInterval(callback: () => void, ms: number): Timer {
  return setInterval(callback, ms);
}

function linkAbort(parent: rc<__AbortState>, child: rc<__AbortState>, sig: AbortSignal): void {
  sig.onAbort((): void => {
    triggerAbort(child, parent.reason);
  });
}

export class AbortSignal {
  readonly __state: rc<__AbortState>;

  constructor(state: rc<__AbortState>) {
    this.__state = state;
  }

  get aborted(): boolean {
    return this.__state.aborted;
  }

  get reason(): string | undefined {
    return this.__state.aborted ? this.__state.reason : undefined;
  }

  /** Token nativo para pasar directamente a operaciones cancelables del runtime. */
  token(): CancellationToken {
    return cancellationToken(this.__state.source);
  }

  /** Registra un oyente para el evento "abort". Devuelve un id para removeListener. */
  onAbort(listener: () => void): number {
    if (this.__state.aborted) return 0;
    const id: number = this.__state.nextId;
    this.__state.nextId = id + 1;
    this.__state.listeners.push(new __AbortListener(id, listener));
    return id;
  }

  addEventListener(event: string, listener: () => void): number {
    if (event != "abort") return 0;
    return this.onAbort(listener);
  }

  removeAbortListener(id: number): void {
    if (id <= 0) return;
    const kept: __AbortListener[] = [];
    for (const item of this.__state.listeners) {
      if (item.id != id) kept.push(item);
    }
    this.__state.listeners = kept;
  }

  static abort(reason: string = "AbortError: This operation was aborted"): AbortSignal {
    const state: rc<__AbortState> = new __AbortState();
    triggerAbort(state, reason);
    return new AbortSignal(state);
  }

  static timeout(ms: number): AbortSignal {
    const state: rc<__AbortState> = new __AbortState();
    const delay: number = ms < 0 ? 0 : ms;
    const handle: Timer = setTimeout((): void => {
      triggerAbort(state, "TimeoutError: The operation was aborted due to timeout");
    }, delay);
    state.timers.push(handle);
    return new AbortSignal(state);
  }

  static any(signals: AbortSignal[]): AbortSignal {
    const state: rc<__AbortState> = new __AbortState();
    for (const sig of signals) {
      if (sig.aborted) {
        triggerAbort(state, sig.reason ?? "AbortError: This operation was aborted");
        return new AbortSignal(state);
      }
    }
    for (const sig of signals) {
      linkAbort(sig.__state, state, sig);
    }
    return new AbortSignal(state);
  }
}

export class AbortController {
  readonly signal: AbortSignal;

  constructor() {
    this.signal = new AbortSignal(new __AbortState());
  }

  abort(reason: string = "AbortError: This operation was aborted"): void {
    triggerAbort(this.signal.__state, reason);
  }
}
