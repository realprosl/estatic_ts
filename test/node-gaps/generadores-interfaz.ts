interface Fuente { nombre: string; g(): Generator<number> }
class A { nombre = "a"; xs = [1, 2]; *g(): Generator<number> { yield* this.xs; } } class B { nombre = "b"; *g(): Generator<number> { yield 9; } }
const fs: Fuente[] = [new A(), new B()]; function corre(f: Fuente): number { let s = 0; for (const x of f.g()) s += x; return s; } console.log(fs.map((f) => corre(f)));
class Bosque { arboles: rc<A>[] = []; *todo(): Generator<number> { for (const a of this.arboles) yield* a.g(); } } const b = new Bosque(); b.arboles.push(new A()); b.arboles.push(new A());
for (const x of b.todo()) { console.log(x); } console.log(b.arboles.length);
class Filas { filas: string[][] = [["una fila larga de texto", "dos"], ["tres filas con texto largo"]]; *g(): Generator<string> { for (const f of this.filas) for (const c of f) yield c; } }
const fi = new Filas(); let vueltas = 0; for (const c of fi.g()) { console.log(c); vueltas++; } console.log(fi.filas.length);
