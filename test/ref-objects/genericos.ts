class Nodo<T> { valor: T; next: Nodo<T> | undefined = undefined; constructor(v: T) { this.valor = v; } }
class Pila<T> { cima: Nodo<T> | undefined = undefined; n: number = 0; push(v: T): void { const x = new Nodo<T>(v); x.next = this.cima; this.cima = x; this.n++; } pop(): T | undefined { const c = this.cima; if (c === undefined) return undefined; this.cima = c.next; this.n--; return c.valor; } }
class P { x: number = 0; }
const s = new Pila<P>(); const p = new P(); s.push(p); s.push(new P()); const q = s.pop(); if (q !== undefined) { q.x = 3; } const r = s.pop(); if (r !== undefined) { r.x = 7; } console.log(p.x, s.n, s.pop() === undefined);
function primero<T>(xs: T[]): T { return xs[0]; } const ps = [p]; primero(ps).x = 99; console.log(p.x);
function intercambia<T>(xs: T[], i: number, j: number): void { const t = xs[i]; xs[i] = xs[j]; xs[j] = t; } const ns = [1, 2, 3]; intercambia(ns, 0, 2); console.log(ns.join(","));
const sn = new Pila<number[]>(); sn.push(ns); ns.push(4); const top = sn.pop(); console.log(top !== undefined ? top.length : -1, top === ns);
