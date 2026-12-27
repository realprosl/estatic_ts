class Cuenta { private n = 2; static total = 0; get valor(): number { return this.n; } set valor(v: number) { if (v < 0) v = 0; this.n = v; } get doble(): number { return this.valor * 2; } get hijos(): string[] { return ["a", "b"]; } sube(): void { this.valor = this.valor + 1; } }
const c = new Cuenta(); console.log(c.valor); c.valor = 5; c.sube(); console.log(c.valor, c.doble, c.hijos.length, c.hijos[1].toUpperCase()); c.valor = -3; console.log(c.valor, `${c.doble}`);
if (c.valor) console.log("no"); else console.log("cero"); const xs = [c].map((x) => x.doble); console.log(xs);
let get = 1; const set = 2; get += set; console.log(get); class R { get = 3; set(n: number): number { return n + this.get; } } console.log(new R().set(4), new R().get);
