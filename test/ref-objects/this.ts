class Q { partes: string[] = []; limite: number = 0; de(t: string): Q { this.partes.push("from " + t); return this; } max(n: number): Q { this.limite = n; return this; } txt(): string { return this.partes.join(" ") + " limit " + this.limite; } }
const q = new Q().de("t").max(3); console.log(q.txt()); class A { v: number = 0; add(n: number): this { this.v += n; return this; } } const b = new A(); b.add(1).add(2); console.log(b.v);
class T { done: boolean = false; } const lista = [new T(), new T()]; for (const t of lista) t.done = true; console.log(lista.filter((t: T): boolean => t.done).length);
class Nodo { hijos: Nodo[] = []; idx: Map<string, Nodo> = new Map<string, Nodo>(); par: [Nodo, number] | undefined = undefined; n: number; constructor(n: number) { this.n = n; } }
const r = new Nodo(1); r.hijos.push(new Nodo(2)); r.idx.set("a", r.hijos[0]); r.par = [r, 5]; r.hijos[0].n = 9; console.log(r.idx.get("a")!.n, r.par[0] === r); r.par[1] = 6; const p2 = r.par; p2[1] = 7; console.log(r.par[1]);
class Reg { static inst: Reg | undefined = undefined; n: number = 0; static get(): Reg { if (Reg.inst === undefined) Reg.inst = new Reg(); return Reg.inst; } } Reg.get().n++; Reg.get().n++; console.log(Reg.get().n);
class Cb { cbs: (() => void)[] = []; n: number = 0; constructor() { this.cbs.push((): void => { this.n++; }); } run(): Cb { for (const c of this.cbs) c(); return this; } } console.log(new Cb().run().run().n);
interface Mut { x: number; } function ambos(a: Mut, b: Mut): void { a.x = 1; b.x = 2; } const m: Mut = { x: 0 }; ambos(m, m); console.log(m.x);
