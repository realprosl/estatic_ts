interface Evento { tipo: string; dato: number; }
type Oyente = (e: Evento) => void;
class Emisor { oyentes: Map<string, Oyente[]> = new Map<string, Oyente[]>();
  on(t: string, f: Oyente): void { const l = this.oyentes.get(t); if (l === undefined) { this.oyentes.set(t, [f]); } else { l.push(f); } }
  off(t: string, f: Oyente): void { const l = this.oyentes.get(t); if (l !== undefined) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); } }
  emit(e: Evento): void { const l = this.oyentes.get(e.tipo); if (l !== undefined) for (const f of l) f(e); }
}
class Contador { n: number = 0; vistos: Evento[] = []; conecta(e: Emisor): void { e.on("suma", (ev: Evento): void => { this.n += ev.dato; this.vistos.push(ev); ev.dato = 0; }); } }
const em = new Emisor(); const c1 = new Contador(); const c2 = new Contador(); c1.conecta(em); c2.conecta(em);
const ev: Evento = { tipo: "suma", dato: 5 }; em.emit(ev); console.log(c1.n, c2.n, ev.dato, c1.vistos[0] === c2.vistos[0]);
ev.dato = 7; em.emit(ev); console.log(c1.n, c2.n, c1.vistos.length, c1.vistos[0].dato);
let total = 0; const suma = (e: Evento): void => { total += e.dato; }; em.on("otro", suma); em.emit({ tipo: "otro", dato: 3 }); console.log(total); total = 10; em.emit({ tipo: "otro", dato: 3 }); console.log(total);
em.off("otro", suma); em.emit({ tipo: "otro", dato: 3 }); console.log(total);
