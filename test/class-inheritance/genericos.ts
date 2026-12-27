class Base<T> {
  protected items: T[] = [];
  constructor(first: T) { this.add(first); }
  add(x: T): this { this.items.push(x); return this; }
  get(i: number): T { return this.items[i]; }
  size(): number { return this.items.length; }
  map<U>(f: (x: T) => U): U[] { return this.items.map(f); }
}
class Caja<T> extends Base<T> {
  constructor(first: T, public note: string) { super(first); }
  last(): T { return this.items[this.items.length - 1]; }
}
class Palabras extends Base<string> {
  add(x: string): this { return super.add(x.toUpperCase()); }
  join(): string { return this.items.join("-"); }
}
class Pares<K, V> extends Caja<[K, V]> { keys(): K[] { return this.items.map((p) => p[0]); } }
class Node2<T> { next: Leaf<T> | undefined = undefined; constructor(public value: T) {} }
class Leaf<T> extends Node2<T> { extra: number = 1; }
const c = new Caja<number>(1, "n"); c.add(2).add(3); console.log(c.last(), c.size(), c.note, c.map((x) => x * 2));
const w = new Palabras("hola"); w.add("que").add("tal"); console.log(w.join(), w);
const bases: Base<string>[] = [w, new Base<string>("x"), new Caja("y", "z")]; for (const b of bases) { b.add("fin"); console.log(b.size(), b.get(b.size() - 1)); }
const pares = new Pares<string, number>(["a", 1], "p"); pares.add(["b", 2]); console.log(pares.keys(), pares.last());
const n = new Node2<number>(1); const l = new Leaf<number>(2); n.next = l; l.next = new Leaf<number>(3); console.log(l.next.value + n.next.extra, n);
