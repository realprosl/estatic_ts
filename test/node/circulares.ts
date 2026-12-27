// Grafos circulares y DAG compartidos en node:assert y node:util bajo --node.
import assert from "node:assert";
import util from "node:util";

class Nodo {
  valor: number;
  siguiente?: Nodo;
  constructor(valor: number) {
    this.valor = valor;
  }
}

const a = new Nodo(1);
a.siguiente = a;
const b = new Nodo(1);
b.siguiente = b;
const c = new Nodo(2);
c.siguiente = c;

// 1-ciclo vs 2-ciclo con los mismos valores
const d1 = new Nodo(1);
const d2 = new Nodo(1);
d1.siguiente = d2;
d2.siguiente = d1;

// Mutuamente circulares con valores distintos en el segundo nodo
const e1 = new Nodo(1);
const e2 = new Nodo(9);
e1.siguiente = e2;
e2.siguiente = e1;

// DAG compartido vs copia estructural
const hoja = new Nodo(7);
const dag1 = { izquierda: hoja, derecha: hoja };
const dag2 = { izquierda: new Nodo(7), derecha: new Nodo(7) };

console.log(
  util.isDeepStrictEqual(a, a),
  util.isDeepStrictEqual(a, b),
  util.isDeepStrictEqual(a, c),
  util.isDeepStrictEqual(a, d1),
  util.isDeepStrictEqual(a, e1),
  util.isDeepStrictEqual(dag1, dag2),
);

assert.strictEqual(a, a);
assert.notStrictEqual(a, b);
assert.deepStrictEqual(a, b);
assert.deepStrictEqual(a, d1);
assert.deepStrictEqual(dag1, dag2);
assert.notDeepStrictEqual(a, c);
assert.notDeepStrictEqual(a, e1);

// Array y Map circulares (con any)
const listaA: any[] = [1];
listaA.push(listaA);
const listaB: any[] = [1];
listaB.push(listaB);
const listaC: any[] = [2];
listaC.push(listaC);

const mapaA = new Map<string, any>();
mapaA.set("self", mapaA);
const mapaB = new Map<string, any>();
mapaB.set("self", mapaB);

console.log(
  util.isDeepStrictEqual(listaA, listaB),
  util.isDeepStrictEqual(listaA, listaC),
  util.isDeepStrictEqual(mapaA, mapaB),
);

assert.deepStrictEqual(listaA, listaB);
assert.notDeepStrictEqual(listaA, listaC);
assert.deepStrictEqual(mapaA, mapaB);

// Rompemos los ciclos al terminar para que LSan compruebe 0 fugas
a.siguiente = undefined;
b.siguiente = undefined;
c.siguiente = undefined;
d1.siguiente = undefined;
d2.siguiente = undefined;
e1.siguiente = undefined;
e2.siguiente = undefined;
listaA.length = 0;
listaB.length = 0;
listaC.length = 0;
mapaA.clear();
mapaB.clear();
