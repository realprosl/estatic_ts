class Vacia {} class Hija extends Vacia {} class Campos extends Hija { n: number = 1; s: string = "a"; l: number[] = [1]; o: Vacia = new Hija(); u: string | undefined = undefined; }
class Ciclo extends Campos { me: Ciclo | undefined = undefined; opt?: number; }
console.log(new Vacia(), new Hija(), new Campos()); const c = new Ciclo(); c.me = c; console.log(c); c.me = undefined; console.log(JSON.stringify([new Campos(), c])); console.log([new Hija()], new Map<string, Vacia>([["k", new Campos()]]));
console.log(`${Object.keys(new Campos()).join()}`);
class Punto { constructor(public x: number, public y: number) {} } class Punto3 extends Punto { constructor(x: number, y: number, public z: number) { super(x, y); } }
const p: Punto = new Punto3(1, 2, 3); console.log(p, [p, new Punto(0, 0)]);
