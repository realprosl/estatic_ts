class LRU<K, V> {
  #map = new Map<K, V>(); #max: number; hits = 0;
  constructor(max = 2) { this.#max = max; }
  get size() { return this.#map.size; }
  get(key: K): V | undefined { const v = this.#map.get(key); if (v === undefined) return undefined; this.hits++; this.#map.delete(key); this.#map.set(key, v); return v; }
  set(key: K, value: V): this { if (this.#map.has(key)) this.#map.delete(key); else if (this.#map.size >= this.#max) { const oldest = this.#map.keys().next().value as K; this.#map.delete(oldest); } this.#map.set(key, value); return this; }
  *[Symbol.iterator]() { yield* this.#map.entries(); }
  toJSON() { return [...this.#map.values()]; }
}
const c = new LRU<string, number>(2); c.set("a", 1).set("b", 2); c.get("a"); c.set("c", 3); console.log(c.size, c.get("b"), c.get("a"), c.hits);
