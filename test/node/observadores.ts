interface EventMap { change: { key: string; value: number }; reset: boolean; error: Error }
type Listener<T> = (payload: T) => void;
class Emitter {
  private listeners: { [K in keyof EventMap]?: Listener<EventMap[K]>[] } = {};
  on<K extends keyof EventMap>(event: K, fn: Listener<EventMap[K]>): () => void {
    const list = this.listeners[event] ?? [];
    this.listeners[event] = [...list, fn];
    return () => { this.listeners[event] = this.listeners[event]?.filter((l) => l !== fn); };
  }
  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void { this.listeners[event]?.forEach((fn) => fn(payload)); }
}
class Store extends Emitter {
  #values: Record<string, number> = {};
  #total = 0;
  set(key: string, value: number) {
    this.#total += value - (this.#values[key] ?? 0);
    this.#values[key] = value;
    this.emit("change", { key, value });
  }
  get total() { return this.#total; }
  set total(v: number) { this.#total = v; }
  has(key: string) { return key in this.#values; }
  static isStore(o: Store): boolean { return #total in o; }
}
const s = new Store();
const log: string[] = [];
const off = s.on("change", ({ key, value }) => log.push(`${key}=${value}`));
s.on("error", (e) => log.push(e.message));
s.set("a", 2); s.set("b", 3); s.set("a", 10);
off();
s.set("c", 1);
s.emit("error", new Error("ay"));
s.total += 5; s.total++;
console.log(log, s.total, s.has("a"), s.has("z"), Store.isStore(s));
class Signal<T> {
  private subs = new Set<(v: T) => void>();
  constructor(private _value: T) {}
  get value(): T { return this._value; }
  set value(v: T) { if (v === this._value) return; this._value = v; for (const f of this.subs) f(v); }
  subscribe(f: (v: T) => void) { this.subs.add(f); f(this._value); return () => this.subs.delete(f); }
  map<U>(fn: (v: T) => U): Signal<U> { const out = new Signal(fn(this._value)); this.subscribe((v) => { out.value = fn(v); }); return out; }
}
const n = new Signal(1);
const dbl = n.map((x) => x * 2);
const stop = dbl.subscribe((v) => console.log("doble", v));
n.value = 5; n.value += 1; n.value = 6;
console.log(stop(), dbl.value);
