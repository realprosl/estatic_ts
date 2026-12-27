class Cola { esperan: (() => void)[] = []; ocupado: boolean = false; log: string[] = [];
  async toma(): Promise<void> { if (!this.ocupado) { this.ocupado = true; return; } await new Promise<void>((r: () => void): void => { this.esperan.push(r); }); }
  suelta(): void { const s = this.esperan.shift(); if (s !== undefined) s(); else this.ocupado = false; } }
const c = new Cola(); async function tarea(n: string, ms: number): Promise<string> { await c.toma(); c.log.push("+" + n); await pausa(ms); c.log.push("-" + n); c.suelta(); return n; }
function pausa(ms: number): Promise<void> { return new Promise<void>((r: () => void): void => { setTimeout(r, ms); }); }
class Sesion { datos: Map<string, number[]> = new Map<string, number[]>(); async carga(k: string): Promise<number[]> { const y = this.datos.get(k); if (y !== undefined) return y; await pausa(1); const n = [k.length]; this.datos.set(k, n); return n; } }
async function main(): Promise<void> { const ps: Promise<string>[] = [tarea("a", 5), tarea("b", 1), tarea("c", 1)]; const rs = await Promise.all(ps); console.log(rs.join(""), c.log.join(" "), ps.length);
  const s = new Sesion(); const x = await s.carga("hola"); x.push(1); const y = await s.carga("hola"); console.log(y.length, x === y); const objs = [s, s]; for (const o of objs) { const v = await o.carga("k"); v.push(2); } console.log(s.datos.get("k")!.length); let n = 0; const suma = async (k: number): Promise<void> => { await pausa(1); n += k; }; await Promise.all([suma(1), suma(2)]); console.log(n); }
main();
