class A {
  #n = 1; static #c = 0; x = 2;
  constructor() { A.#c++; }
  #inc(by = 1): void { this.#n += by; }
  bump(): number { this.#inc(); this.#inc(3); return this.#n; }
  get total(): number { return this.#n; }
  set total(v: number) { this.#n = v; }
  static get count(): number { return A.#c; }
  is(o: A): boolean { return #n in o; }
}
class B extends A { #n = "b"; get name(): string { return this.#n; } }
const a = new A(); const b = new B();
console.log(a.bump(), b.bump(), b.name, A.count, a.is(b));
a.total += 5; a.total++; ++a.total; console.log(a.total, a, JSON.stringify(a), Object.keys(a));
enum S { Todo = "todo", Done = "done" }
const by = { [S.Todo]: 0, [S.Done]: 0 };
const all: S[] = [S.Todo, S.Done, S.Todo];
for (const s of all) by[s]++;
console.log(by, by[S.Todo]);
const k = "din" + "amica"; const d = { [k]: 1, fija: 2 }; console.log(d, d[k]);
const rec: Record<S, number> = { [S.Todo]: 1, [S.Done]: 2 }; rec[all[1]] += 10; console.log(rec);
const count: Record<string, number> = {};
for (const w of "a b a".split(" ")) { count[w] ??= 0; count[w]++; count[w] += 2; }
console.log(count, count["a"]++, count);
function f() { return { a: 1, b: "x", c: [1] }; }
const { a: aa, ...resto } = f(); console.log(aa, resto, resto.c.length);
let x: number | undefined; x = 3; x += 1; x++; console.log(x);
const extra = { ...f(), d: true, a: "z" }; console.log(extra);
let p = 1, q = 2; [p, q] = [q, p]; console.log(p, q);
for (let i = 0, n = 3; i < n; i++) console.log(i);
const obj = { add(n: number): number { return n + 1; }, async z(): Promise<number> { return 1; } };
console.log(obj.add(1)); obj.z().then((v) => console.log("z", v));
const id = <T>(v: T): T => v; console.log(id(3), id("s"));
type Key = "a" | "b"; const o2 = { a: 1, b: 2 }; const ks: Key[] = ["a", "b"]; for (const kk of ks) { o2[kk] *= 10; console.log(o2[kk]); }
const merged = { ...count, z: 1 }; console.log(merged);
const cfg: Record<Key, () => string> = { a: () => "A", b() { return "B"; } }; console.log(ks.map((z) => cfg[z]()));
class It { constructor(private readonly xs: number[]) {} *[Symbol.iterator](): IterableIterator<number> { yield* this.xs; } }
const it = new It([1, 2, 3]); for (const v of it) console.log(v); console.log([...it, 4], Math.max(...it), Array.from(it), new Set(it).size); const [h, ...t] = it; console.log(h, t);
