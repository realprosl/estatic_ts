// WeakMap, WeakSet y WeakRef en --node: clases, interfaces, arrays, alias y 0 fugas.
class Clave {
  id: number;
  constructor(id: number) {
    this.id = id;
  }
}
interface Etiqueta {
  nombre: string;
}

const mapa = new WeakMap<Clave, string>();
const alias = mapa;
let a = new Clave(1);
const b = new Clave(2);
mapa.set(a, "uno").set(b, "dos");

const vistos = new WeakSet<Clave>();
vistos.add(a).add(b);

const debil = new WeakRef(b);
const vivo = debil.deref();
console.log(
  mapa.get(a) ?? "-",
  alias.get(b) ?? "-",
  mapa.has(a),
  vistos.has(a),
  vistos.has(b),
  vivo === undefined ? 0 : vivo.id,
);

console.log(mapa.delete(b), mapa.delete(b), mapa.has(b), vistos.delete(a), vistos.has(a));

// Reasignar a libera la clave anterior; la nueva instancia no está en el mapa.
a = new Clave(3);
console.log(mapa.has(a), mapa.get(a) ?? "-");

// Claves de interfaz y de array.
const porEtiqueta = new WeakMap<Etiqueta, number>();
const e1: Etiqueta = { nombre: "alfa" };
const e2: Etiqueta = { nombre: "beta" };
porEtiqueta.set(e1, 10).set(e2, 20);
console.log(porEtiqueta.get(e1) ?? -1, porEtiqueta.get(e2) ?? -1, porEtiqueta.has(e1));

const porLista = new WeakMap<number[], string>();
const lista = [1, 2, 3];
porLista.set(lista, "ok");
console.log(porLista.get(lista) ?? "-", porLista.has([1, 2, 3]));

// Escala O(1): 5000 claves efímeras + lecturas.
const grande = new WeakMap<Clave, number>();
const vivas: Clave[] = [];
for (let i = 0; i < 5000; i++) {
  const k = new Clave(i);
  grande.set(k, i * 2);
  if (i % 500 === 0) vivas.push(k);
}
let suma = 0;
for (const k of vivas) suma += grande.get(k) ?? 0;
console.log(vivas.length, suma);
