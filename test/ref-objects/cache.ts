class Item { id: number; usos: number = 0; tags: string[] = []; constructor(id: number) { this.id = id; } }
class Cache { items: Map<number, Item> = new Map<number, Item>(); creados: number = 0;
  get(id: number): Item { const v = this.items.get(id); if (v !== undefined) { v.usos++; return v; } const n = new Item(id); this.creados++; this.items.set(id, n); return n; }
}
const cache = new Cache(); const a = cache.get(1); const b = cache.get(1); a.tags.push("x"); console.log(b.tags.length, a === b, cache.creados, b.usos);
const t = a.tags; t.push("y"); console.log(b.tags.join("+")); const m = cache.items; m.delete(1); console.log(cache.items.size, cache.get(1) === a);
const claves = new Map<Item, string>(); claves.set(a, "a"); claves.set(cache.get(1), "nuevo"); console.log(claves.get(a), claves.get(b), claves.size);
const s = new Set<Item>(); s.add(a); s.add(b); s.add(cache.get(1)); console.log(s.size, s.has(b)); for (const [k, v] of claves) { k.usos = 50; } console.log(a.usos);
for (const it of cache.items.values()) it.usos = 9; console.log(cache.get(1).usos);
