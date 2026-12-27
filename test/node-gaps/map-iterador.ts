class LRU<K, V> { private map = new Map<K, V>(); constructor(private max: number) {} get(k: K): V | undefined { const v = this.map.get(k); if (v !== undefined) { this.map.delete(k); this.map.set(k, v); } return v; }
  set(k: K, v: V): void { this.map.delete(k); this.map.set(k, v); if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!); } keys(): string { return [...this.map.keys()].join(","); } }
const c = new LRU<string, number>(2); c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3); console.log(c.keys()); const n = new LRU<number, string>(3); for (let i = 0; i < 20000; i++) n.set(i, "x"); console.log(n.keys());
const s = new Set(["x", "y"]); console.log(s.values().next().value, s.keys().next().done, s.entries().next().value); const e = new Map<string, number>(); console.log(e.keys().next().done, e.values().next().value);
const m = new Map([["a", { n: 1 }], ["b", { n: 2 }]]); const it = m.entries(); let r = it.next(); while (!r.done) { console.log(r.value); r = it.next(); } for (const [k, v] of m.entries()) console.log(k, v.n); const ks = m.keys(); console.log(ks.next().value); for (const k of ks) console.log("queda", k); console.log(Array.from(m.values()).length);
const pairs = ["p", "q"].map((x, i) => [x, i] as [string, number]); console.log(new Map(pairs).get("q"), new Map(m).size, new Map([[1, [1, 2]]]).get(1)); const w = new Map([["k", true]]); w.set("z", false); console.log(w);
const m3 = new Map<string, number>(); m3.set("a", 1); m3.set("b", 2);
console.log(m3.keys().next().value); const v3 = m3.values().next(); console.log(v3.done, v3.value);
const e3 = m3.entries(); console.log(e3.next().value); for (const k of m3.keys()) console.log(k);
