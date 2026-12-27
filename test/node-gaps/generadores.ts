class Tree {
  items: number[] = []; hijos: rc<Tree>[] = [];
  constructor(public name: string) {}
  *values(): Generator<number> { for (const x of this.items) yield x; }
  *walk(depth: number = 0): Generator<string> { yield "-".repeat(depth) + this.name; for (const h of this.hijos) yield* h.walk(depth + 1); }
  static *of(n: number): Generator<number> { for (let i = 0; i < n; i++) yield i * i; }
  *pares(): Generator<number> { for (const v of this.values()) if (v % 2 === 0) yield v; }
  suma(): number { let s = 0; for (const v of this.values()) s += v; return s; }
  *doble(): IterableIterator<number> { yield* this.items; yield* this.values(); }
  *cuenta(): Generator<number> { while (this.items.length > 0) { this.items.pop(); yield this.items.length; } }
}
const t = new Tree("raiz"); t.items = [1, 2, 3, 4];
const a: rc<Tree> = new Tree("a"); const b: rc<Tree> = new Tree("b"); const c: rc<Tree> = new Tree("c"); a.hijos.push(c); t.hijos.push(a); t.hijos.push(b);
console.log([...t.values()], [...t.walk()], [...t.pares()], t.suma(), [...t.doble()], [...Tree.of(4)]);
for (const s of t.walk(1)) console.log(s);
const it = t.values(); console.log(it.next().value, it.next().value); for (const r of it) console.log("resto", r); console.log(it.next().done);
t.items = [1, 2, 3]; console.log([...t.cuenta()], t.items);
function f(): void { let r: rc<Tree> = new Tree("local"); r.items = [1, 2, 3]; for (const x of r.values()) { console.log(x); } }
f();
console.log([...new Tree("temp").walk()], Array.from(t.values()));
