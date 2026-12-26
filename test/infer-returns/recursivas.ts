function fact(n: number) { if (n <= 1) return 1; return n * fact(n - 1); }
function fib(n: number) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
function fact2(n: number) { if (n > 1) { const r = fact2(n - 1); return n * r; } return 1; }
function alReves(n: number) { if (n > 0) return alReves(n - 1) + "x"; return ""; }
console.log(fib(10), fact(5), fact2(5), alReves(3));
function esPar(n: number) { if (n == 0) return true; return esImpar(n - 1); }
function esImpar(n: number) { if (n == 0) return false; return esPar(n - 1); }
console.log(esPar(10), esImpar(10));
// El tipo de una crece con el de la otra.
function f(n: number) { if (n <= 0) return 1; return g(n - 1); }
function g(n: number) { if (n <= 0) return "x"; return f(n - 1); }
const v = f(1); const w = f(2); console.log(typeof v, typeof w);
function busca(xs: number[], at: number, n: number) { if (at >= xs.length) return undefined; if (xs[at] == n) return at; return busca(xs, at + 1, n); }
console.log(busca([5, 6, 7], 0, 7) ?? -1, busca([5], 0, 9) ?? -1);
class Nodo { valor: number; hijos: rc<Nodo>[] = []; constructor(valor: number) { this.valor = valor; } }
function suma(n: rc<Nodo>) { let t = n.valor; for (const h of n.hijos) t = t + suma(h); return t; }
function aplana(n: rc<Nodo>) { const out: number[] = [n.valor]; for (const h of n.hijos) for (const x of aplana(h)) out.push(x); return out; }
const arbol: rc<Nodo> = new Nodo(1); const rama: rc<Nodo> = new Nodo(3); rama.hijos.push(new Nodo(4)); arbol.hijos.push(new Nodo(2)); arbol.hijos.push(rama);
console.log(suma(arbol), aplana(arbol).join(","));
class Pila { xs: number[] = []; vacia() { return this.xs.length == 0; } cuenta(n: number) { if (n == 0) return this.vacia() ? 0 : 1; return this.cuenta(n - 1); } }
const p = new Pila(); p.xs.push(1); console.log(p.cuenta(3), p.vacia());
// Un for (;;) sin break solo termina con su return.
function cuando(n: number) { for (let i = 0; ; i++) { if (i * i > n) return i; } }
console.log(cuando(10) + 1);
// Cadena: el tipo llega desde el final.
function uno(n: number) { const r = dos(n); return r + "1"; }
function dos(n: number) { return tres(n) + "2"; }
function tres(n: number) { return n > 0 ? uno(n - 1) : "3"; }
console.log(uno(1));
