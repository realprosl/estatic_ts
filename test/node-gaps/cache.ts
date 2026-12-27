class LRU<K, V> { private map = new Map<K, V>(); constructor(private max: number) {}
  get(k: K): V | undefined { const v = this.map.get(k); if (v !== undefined) { this.map.delete(k); this.map.set(k, v); } return v; }
  set(k: K, v: V): void { this.map.delete(k); this.map.set(k, v); if (this.map.size > this.max) this.map.delete([...this.map.keys()][0]); } }
const c = new LRU<string, number>(2); c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3); console.log(c.get("a"), c.get("b"), c.get("c"));
const n = new LRU<number, string>(1); n.set(1, "x"); console.log(n.get(1), n.get(2));
