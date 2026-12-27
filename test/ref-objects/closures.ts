let n = 0; const get = (): number => n; n = 5; console.log(get());
function f(): (() => number)[] { let k = 1; const lee = (): number => k; const sube = (): number => { k++; return k; }; k = 10; return [lee, sube]; }
const [lee, sube] = f(); console.log(lee(), sube(), lee());
class Boton { texto: string; clicks: number = 0; alPulsar: () => void; constructor(t: string) { this.texto = t; this.alPulsar = (): void => { this.clicks++; }; } }
const b = new Boton("ok"); b.alPulsar(); b.alPulsar(); const b2 = b; b2.alPulsar(); console.log(b.clicks, b2.texto);
const pulsa = b.alPulsar; pulsa(); console.log(b2.clicks);
function acumula(xs: number[]): () => number { return (): number => { let t = 0; for (const x of xs) t += x; return t; }; }
const xs = [1, 2]; const ac = acumula(xs); xs.push(10); console.log(ac());
const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) { fs.push((): number => i * 10); } console.log(fs.map((g: () => number): number => g()).join(","));
const obj = { v: 1 }; const lo = (): number => obj.v; obj.v = 8; console.log(lo());
