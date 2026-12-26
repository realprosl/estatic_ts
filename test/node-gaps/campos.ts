class Clase { v = 5; } class Caja<T> { constructor(public x: T) {} }
class A {
  private map = new Map<string, number[]>(); items = new Set<string>(); cfg = new Clase(); list = [1, 2]; names = ["a"]; readonly fijo = "z"; static lista = [1, 2, 3];
  caja = new Caja(3); caja2 = new Caja<string>("s"); obj = { a: 1, b: "x" }; set2 = new Set([1, 2]); mapa2 = new Map<string, number>([["a", 1], ["b", 2]]); mat = [[1], [2, 3]];
  f = (x: number): number => x + 1; g = (x: number) => x * 2; h = (): string => "h" + this.names.length; prod = 60 * 1000; neg = !true; suma = "a" + 1; suma2 = 1 + 2;
  privado = 3; copia = this.privado + 1; vacia: number[] = []; dentro = [new Clase()]; fecha = Date.now(); puro = async (n: number): Promise<number> => n;
  poner(k: string, n: number): void { const l = this.map.get(k) ?? []; l.push(n); this.map.set(k, l); this.items.add(k); }
  ver(): void { console.log(this.map, this.items, this.cfg.v, this.list, this.names, this.fijo, A.lista, this.caja.x, this.caja2.x, this.obj.a, this.obj.b, this.set2, this.mapa2, this.mat, this.prod, this.neg, this.suma, this.suma2, this.copia, this.dentro.length, this.fecha > 0); }
}
const a = new A(); a.poner("k", 1); a.poner("k", 2); a.poner("j", 3); a.list.push(9); a.ver(); console.log(a.f(1), a.g(4), a.h()); const b = new A(); console.log(b.list, b.names); async function m(): Promise<void> { console.log(await a.puro(4)); } m();
