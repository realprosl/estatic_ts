interface Forma { area(): number; nombre: string; }
class Cuadrado { nombre: string = "cuadrado"; lado: number; constructor(l: number) { this.lado = l; } area(): number { return this.lado * this.lado; } }
class Circulo { nombre: string = "circulo"; r: number; constructor(r: number) { this.r = r; } area(): number { return 3 * this.r * this.r; } crece(): void { this.r++; } }
function total(fs: Forma[]): number { let t = 0; for (const f of fs) t += f.area(); return t; }
const cs: Cuadrado[] = [new Cuadrado(2), new Cuadrado(3)]; console.log(total(cs)); const fs: Forma[] = cs; fs[0].nombre = "raro"; console.log(cs[0].nombre, cs[0] === fs[0], fs.length);
const mix: Forma[] = [cs[0], new Circulo(1)]; for (const m of mix) { if (m instanceof Circulo) { m.crece(); m.nombre = "grande"; } } console.log(mix[1].area(), mix[1].nombre, total(mix));
cs[0].lado = 10; console.log(mix[0].area());
interface ConNombre { nombre: string; } function ponNombre(o: ConNombre, n: string): ConNombre { o.nombre = n; return o; }
const r = ponNombre(cs[1], "otro"); console.log(cs[1].nombre, r === cs[1]);
const p: ConNombre = { nombre: "lit" }; ponNombre(p, "cambiado"); console.log(p.nombre);
const mapa = new Map<string, Forma>(); mapa.set("a", cs[0]); const got = mapa.get("a"); if (got) got.nombre = "desde mapa"; console.log(cs[0].nombre);
