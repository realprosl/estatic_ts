type Accion = { tipo: "suma"; n: number } | { tipo: "borra" } | { tipo: "pon"; clave: string; valor: number };
interface Estado { total: number; claves: Map<string, number>; hist: string[]; }
function reduce(e: Estado, a: Accion): Estado { switch (a.tipo) { case "suma": return { ...e, total: e.total + a.n }; case "borra": return { total: 0, claves: new Map<string, number>(), hist: e.hist }; case "pon": e.claves.set(a.clave, a.valor); e.hist.push(a.clave); return e; } }
const e0: Estado = { total: 0, claves: new Map<string, number>(), hist: [] }; const acc: Accion[] = [{ tipo: "suma", n: 2 }, { tipo: "pon", clave: "k", valor: 4 }, { tipo: "suma", n: 5 }, { tipo: "borra" }, { tipo: "pon", clave: "z", valor: 1 }];
let e = e0; const vistos: Estado[] = []; for (const a of acc) { e = reduce(e, a); vistos.push(e); } console.log(e.total, e.claves.size, e.hist === e0.hist, e0.claves.size, e0.hist.join(","));
console.log(vistos.map((v: Estado): number => v.total).join(","), vistos[0].claves === e0.claves, vistos[0] === vistos[1], vistos[1] === e0);
