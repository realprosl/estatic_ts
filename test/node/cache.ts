interface CacheEntry<T> { value: T; expires: number }
interface CacheOptions { ttl?: number; max?: number; onEvict?: (key: string) => void }
class TTLCache<T> {
  #store = new Map<string, CacheEntry<T>>();
  #now: () => number;
  readonly #opts: Required<Omit<CacheOptions, "onEvict">>;
  static #instances = 0;
  constructor({ ttl = 1000, max = 3, onEvict }: CacheOptions = {}, now: () => number = Date.now) {
    this.#opts = { ttl, max };
    this.#now = now;
    this.onEvict = onEvict;
    TTLCache.#instances++;
  }
  private onEvict?: (key: string) => void;
  static get count() { return TTLCache.#instances; }
  #isExpired(e: CacheEntry<T>): boolean { return e.expires <= this.#now(); }
  set(key: string, value: T): void {
    if (this.#store.size >= this.#opts.max && !this.#store.has(key)) {
      const [first] = this.#store.keys();
      this.#store.delete(first);
      this.onEvict?.(first);
    }
    this.#store.set(key, { value, expires: this.#now() + this.#opts.ttl });
  }
  get(key: string): T | undefined {
    const e = this.#store.get(key);
    if (!e) return undefined;
    if (this.#isExpired(e)) { this.#store.delete(key); return undefined; }
    return e.value;
  }
  getOrCompute(key: string, fn: () => T): T {
    return this.get(key) ?? (() => { const v = fn(); this.set(key, v); return v; })();
  }
  get size() { return this.#store.size; }
  *[Symbol.iterator](): IterableIterator<[string, T]> {
    for (const [k, { value }] of this.#store) yield [k, value];
  }
}
function memoize<A extends string | number, R>(fn: (a: A) => R): (a: A) => R {
  const cache = new Map<A, R>();
  return (a) => { if (!cache.has(a)) cache.set(a, fn(a)); return cache.get(a)!; };
}
let t = 0;
const evicted: string[] = [];
const cache = new TTLCache<number>({ ttl: 10, onEvict: (k) => evicted.push(k) }, () => t);
["a", "b", "c", "d"].forEach((k, i) => cache.set(k, i));
console.log(cache.size, evicted, cache.get("a"), cache.get("d"));
for (const [k, v] of cache) console.log(k, v);
console.log([...cache].map(([k]) => k).join());
t += 10;
console.log(cache.get("b"), cache.size, cache.getOrCompute("z", () => 42), TTLCache.count);
let calls = 0;
const square = memoize((n: number) => { calls++; return n * n; });
console.log(square(4), square(4), square(5), calls);
