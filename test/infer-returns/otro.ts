export function crear(nombre: string) { return { nombre, n: nombre.length }; }
export class Caja { v: number; constructor(v: number) { this.v = v; } doble() { return cuadruple(this.v) / 2; } }
function cuadruple(n: number) { return n * 4; }
export function pila<T>() { const xs: T[] = []; return xs; }
