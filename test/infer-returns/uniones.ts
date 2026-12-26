class P { x: number = 1; } class Q { y: number = 2; }
function pq(p: boolean) { return p ? new P() : new Q(); }
const e = pq(false); if (e instanceof Q) console.log(e.y);
interface Usuario { nombre: string; edad: number }
const ana: Usuario = { nombre: "Ana", edad: 3 };
function usuario(n: number) { if (n == 0) return ana; return { nombre: "Otro", edad: n }; }
console.log(usuario(0).nombre, usuario(4).edad);
function cual(n: number) { if (n == 0) return [1, 2]; if (n == 1) return "s"; return [3]; }
const k = cual(1); console.log(typeof k == "string" ? k : "otro");
function lee(ok: boolean) { if (ok) return { tipo: "ok", valor: 1 } as const; return { tipo: "mal", error: "no" } as const; }
for (const b of [true, false]) { const r = lee(b); if (r.tipo == "ok") console.log(r.valor); else console.log(r.error); }
function lee2(ok: boolean) { if (ok) return { ok: true, valor: 1 }; return { ok: false, valor: "x" }; }
console.log(lee2(true).ok, lee2(false).valor);
// Una unión de clases donde se pide una interfaz que cumplen todas.
interface Animal { nombre: string; voz(): string }
class Perro { nombre = "perro"; voz() { return "guau"; } }
class Gato { nombre = "gato"; vidas = 7; voz() { return "miau"; } }
function elige(n: number) { if (n == 0) return new Perro(); return new Gato(); }
function saluda(a: Animal) { return a.nombre + " " + a.voz(); }
console.log(saluda(elige(0)), saluda(elige(1)), elige(1).nombre);
function quiza(ok: boolean) { if (ok) return { a: 1, b: "x" }; }
const q = quiza(true); if (q) console.log(q.a, q.b); console.log(quiza(false) == undefined);
function nada() { return undefined; }
nada();
type Lado = "izq" | "der";
function lado(l: Lado) { return l; }
function otro(l: Lado, no: boolean) { if (no) return; return l; }
const l: Lado = lado("der"); console.log(l, otro("izq", false) ?? "der", otro("izq", true) ?? "der");
