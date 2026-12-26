class Trabajo { id: number; hecho: boolean = false; notas: string[] = []; constructor(id: number) { this.id = id; } async corre(): Promise<Trabajo> { await espera(1); this.hecho = true; this.notas.push("fin " + this.id); return this; } }
function espera(ms: number): Promise<void> { return new Promise<void>((r: () => void): void => { setTimeout(r, ms); }); }
async function todos(ts: Trabajo[]): Promise<number> { let n = 0; for (const t of ts) { const r = await t.corre(); if (r === t) n++; } return n; }
async function principal(): Promise<void> {
  const ts = [new Trabajo(1), new Trabajo(2)]; const p = todos(ts); ts.push(new Trabajo(3)); console.log(ts[0].hecho); console.log(await p); console.log(ts.map((t: Trabajo): string => t.notas.join("|")).join(";"));
  const rs = await Promise.all(ts.map((t: Trabajo): Promise<Trabajo> => t.corre())); console.log(rs[0] === ts[0], ts[0].notas.length);
}
principal();
