import { crear, Caja, pila } from "./otro";
interface Forma { area(): number; nombre(): string }
class Circulo { r: number; constructor(r: number) { this.r = r; } area() { return 3 * this.r * this.r; } nombre() { return "circulo"; } }
class Cuadrado { l: number; constructor(l: number) { this.l = l; } area() { return this.l * this.l; } nombre() { return "cuadrado"; } }
function describe(f: Forma) { return f.nombre() + " " + f.area(); }
const formas: Forma[] = [new Circulo(2), new Cuadrado(3)];
console.log(describe(new Circulo(1)), formas.map((f) => describe(f)).join("; "));
function elige(n: number, por: Forma) { if (n == 0) return por; if (n == 1) return new Circulo(5); return new Cuadrado(5); }
console.log(elige(1, new Cuadrado(1)).area(), elige(0, new Cuadrado(1)).nombre());
// Genéricas.
function ultimo<T>(xs: T[]) { return xs[xs.length - 1]; }
function parDe<A, B>(a: A, b: B) { return { a, b }; }
function mapea<T, U>(xs: T[], f: (x: T) => U) { const out: U[] = []; for (const x of xs) out.push(f(x)); return out; }
console.log(ultimo([1, 2, 3]), ultimo(["a", "b"]), parDe(1, "z").b, mapea([1, 2], (x) => "n" + x).join(","));
class Pares<T> { items: T[] = []; pon(x: T) { this.items.push(x); return this.items.length; } saca() { return this.items.pop(); } todos() { return this.items; } static de(n: number) { return n * 2; } }
const s = new Pares<string>(); console.log(s.pon("a"), s.pon("b"), s.saca() ?? "-", s.todos().length, Pares.de(4));
// De otro módulo.
console.log(crear("x").nombre, crear("x").n, new Caja(4).doble(), pila<number>().length);
// Sobrecargas: las firmas llevan tipo, la implementación no hace falta.
function formato(x: number): string;
function formato(x: string): string;
function formato(x: number | string) { if (typeof x == "number") return "n" + x; return "s" + x; }
console.log(formato(1), formato("a"));
type R = ReturnType<typeof ultimaR>; function ultimaR() { return { q: 1 }; } const r: R = { q: 5 }; console.log(r.q);
