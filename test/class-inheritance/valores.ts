// Valores por defecto: los pone el método que se ejecuta. Menos y más parámetros, rest, retorno covariante.
class P { greet(who: string = "mundo", n: number = 1): string { return "P " + who + n; } clone(): P { return new P(); } take(a: number, b: number): number { return a + b; } eq(o: P): boolean { return o === this; } sum(...xs: number[]): number { return xs.length; } opt(a?: string): string { return a ?? "nada"; } }
class Q extends P { x: number = 5; greet(who: string = "nadie", n: number = 2): string { return "Q " + who + n; } clone(): Q { const q = new Q(); q.x = this.x + 1; return q; } take(a: number): number { return a * 10; } eq(o: P): boolean { return !super.eq(o); } sum(...xs: number[]): number { let t = 0; for (const x of xs) t += x; return t; } opt(a?: string, b?: number): string { return super.opt(a) + (b ?? -1); } }
const ps: P[] = [new P(), new Q()];
for (const p of ps) { console.log(p.greet(), p.greet("tú"), p.greet("yo", 9), p.take(3, 4), p.eq(p), p.sum(1, 2, 3), p.opt(), p.opt("a")); console.log(p.clone()); }
console.log(new Q().clone().clone().x, new Q().opt("z", 4));
