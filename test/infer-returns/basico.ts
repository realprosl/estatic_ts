// Usada antes de declararse, varios return, literales ensanchados.
console.log(doble(4), nombre(true), signo(-3), nada());
function doble(n: number) { return n * 2; }
function nombre(largo: boolean) { if (largo) return "Ana María"; return "Ana"; }
function signo(n: number) { if (n > 0) return 1; else if (n < 0) return -1; return 0; }
function nada() { console.log("nada"); return 7; }
// T | undefined: con return, sin él al final y con return; a secas.
function buscar(xs: number[], n: number) { for (const x of xs) { if (x == n) return x; } }
function primero(xs: string[]) { if (xs.length == 0) return undefined; return xs[0]; }
function mitad(n: number) { if (n % 2 != 0) return; return n / 2; }
console.log(buscar([1, 2, 3], 2) ?? -1, buscar([1], 9) ?? -1, primero(["a"]) ?? "-", primero([]) ?? "-", mitad(8) ?? 0, mitad(3) ?? 0);
// Unión de tipos.
function mezcla(n: number) { if (n == 0) return "cero"; return n; }
const m = mezcla(3); if (typeof m == "number") console.log(m + 1); else console.log(m.length);
const z = mezcla(0); console.log(typeof z == "string" ? z.toUpperCase() : "no");
// Objetos sin nombre, dentro de otros y en arrays.
function tarea(id: number, title: string) { return { id, title, done: false }; }
const t = tarea(1, "pan"); t.done = true; console.log(t.id, t.title, t.done, tarea(2, "b").title);
function lista(n: number) { const out = [tarea(0, "cero")]; for (let i = 1; i < n; i++) out.push(tarea(i, "t" + i)); return out; }
console.log(lista(3).map((x) => x.title).join(","), lista(2).length);
function anidado() { return { a: { b: [1, 2] }, s: "x" }; }
console.log(anidado().a.b.length, anidado().s);
// Vacío: su tipo sale del otro return.
function pares(n: number) { if (n == 0) return []; return [n, n * 2]; }
console.log(pares(0).length, pares(3).join("-"));
// Tuplas, Map, Set, closures y funciones de orden superior.
function par() { return [1, 2]; }
function mapa() { const r = new Map<string, number>(); r.set("a", 1); return r; }
function contador() { let n = 0; return () => { n = n + 1; return n; }; }
const c = contador(); c(); console.log(par()[1], mapa().get("a") ?? 0, c());
function sumador(a: number) { return (b: number) => a + b; }
console.log(sumador(3)(4), [1, 2, 3].map(sumador(1)).join(","));
// Función dentro de otra, que usa lo de fuera.
function fuera(k: number) { function dentro(x: number) { return x * k; } const r = dentro(5); return r + dentro(1); }
console.log(fuera(2));
function segun(x: number) { switch (x) { case 1: return "uno"; case 2: return "dos"; default: return "muchos"; } }
console.log(segun(1), segun(9));
function letra(k: "a" | "b") { switch (k) { case "a": return 1; case "b": return 2; } }
console.log(letra("b") + 1);
export function exportada(a: number, b = 2) { return a + b; }
console.log(exportada(1));
