function fib(n: number): number { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
console.log(fib(20));
for (let i: number = 0; i < 5; i++) { if (i == 1) { continue; } if (i == 4) { break; } console.log(i); }
let w: number = 3; while (w > 0) { w--; } console.log(w);
function dia(n: number): string { switch (n) { case 1: return "lunes"; case 2: case 3: return "medio"; default: return "otro"; } }
console.log(dia(1), dia(3), dia(9));
interface Punto { x: number; y?: number; }
const p: Punto = { x: 1 }; console.log(p.y ?? -7, p.x); const q: Punto = { ...p, y: 2 }; console.log(q.y ?? -1, p.y ?? -1);
const { x, y } = q; console.log(x, y ?? 0); const [a, b] = [1, "dos"]; console.log(a, b);
class Cuenta { private n: number = 0; static total: number = 0; suma(k: number): Cuenta { this.n += k; Cuenta.total += k; return this; } valor(): number { return this.n; } }
const c: Cuenta = new Cuenta(); console.log(c.suma(2).suma(3).valor(), Cuenta.total);
enum Color { Rojo, Verde = 5, Azul } console.log(Color.Rojo, Color.Verde, Color.Azul);
function par(v: number | string): string { return typeof v === "string" ? "s" + v : "n" + v; } console.log(par(1), par("z"));
