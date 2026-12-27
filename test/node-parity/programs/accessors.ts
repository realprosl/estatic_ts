class Cuenta { private n: number = 2; get valor(): number { return this.n; } set valor(v: number) { this.n = v; } }
const c: Cuenta = new Cuenta();
c.valor = 5;
console.log(c.valor);
