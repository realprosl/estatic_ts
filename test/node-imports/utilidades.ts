import util, { format, inspect, promisify } from "node:util";
class Punto { x = 1; y = 2; }
console.log(inspect({ a: 1, b: ["x"], c: { d: true } }), inspect("texto"), inspect([1, "a"]), util.inspect(new Punto()), inspect(new Map([["a", 1]])));
console.log(format("%s tiene %d años", "Ana", 30), format("%i %f %%", 3.7, "2.5"), format("a", 1, "b"), format("%s", "x", { a: 1 }), format("sin nada"), format("%o", [1]).length > 0);
function leer(name: string, done: (error: Error | null, value: string) => void): void { setTimeout(() => { if (name === "") done(new Error("vacío"), ""); else done(null, name + "!"); }, 1); }
const leerAsync = promisify(leer); console.log(await leerAsync("hola")); try { await leerAsync(""); } catch (e) { console.log((e as Error).message); }
console.log(util.isDeepStrictEqual({ a: [1, 2] }, { a: [1, 2] }), util.isDeepStrictEqual([1], [2]));
