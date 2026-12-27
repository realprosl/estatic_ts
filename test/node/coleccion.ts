interface Entity { id: string }
type Predicate<T> = (item: T) => boolean;
class Collection<T extends Entity> implements Iterable<T> {
  protected items: Map<string, T>;
  constructor(items: T[] = []) { this.items = new Map(items.map((i) => [i.id, i])); }
  add(...items: T[]): this { for (const i of items) this.items.set(i.id, i); return this; }
  find(p: Predicate<T>): T | undefined { for (const i of this) if (p(i)) return i; return undefined; }
  where(p: Predicate<T>): Collection<T> { return new Collection([...this].filter(p)); }
  update(id: string, patch: (t: T) => T): T {
    const cur = this.items.get(id);
    if (!cur) throw new Error(`no hay ${id}`);
    const next = patch(cur);
    this.items.set(id, next);
    return next;
  }
  groupBy<K extends string>(fn: (t: T) => K): Partial<Record<K, T[]>> {
    const out: Partial<Record<K, T[]>> = {};
    for (const i of this) (out[fn(i)] ??= []).push(i);
    return out;
  }
  pluck<K extends keyof T>(key: K): T[K][] { return [...this].map((i) => i[key]); }
  sortBy(value: (t: T) => number): T[] { return [...this].sort((a, b) => value(a) - value(b)); }
  [Symbol.iterator]() { return this.items.values(); }
  get length() { return this.items.size; }
}
interface Product extends Entity { name: string; price: number; kind: "fruta" | "verdura" }
const c = new Collection<Product>().add(
  { id: "a", name: "pera", price: 3, kind: "fruta" },
  { id: "b", name: "ajo", price: 1, kind: "verdura" },
  { id: "c", name: "uva", price: 5, kind: "fruta" },
);
console.log(c.length, c.pluck("name"), c.sortBy((p) => p.price).map((p) => p.id));
const groups = c.groupBy((p) => p.kind);
for (const [k, v] of Object.entries(groups)) console.log(k, v?.map((p) => p.name));
console.log(c.update("a", (p) => ({ ...p, price: 4 })), c.find((p) => p.price > 4)?.name, c.where((p) => p.price < 5).length);
const total = [...c].reduce((s, { price }) => s + price, 0);
console.log(total, Object.fromEntries([...c].map((p) => [p.id, p.price])));
const counts: Record<string, number> = {};
for (const { kind } of c) counts[kind] = (counts[kind] || 0) + 1;
console.log(counts, "a" in counts, Object.entries(counts).map(([k, n]) => `${k}=${n}`));
const copy = structuredClone([...c][0]); copy.name = "otra"; console.log(copy.name, [...c][0].name);
const frozen = Object.freeze({ a: 1, b: [1, 2] }); console.log(frozen.a, Object.assign({}, frozen, { a: 2 }));
