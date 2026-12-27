// --unknown y errores en ejecución
const x: any = { a: { b: 1 } };
const t = (f: () => any) => { try { console.log("ok", f()); } catch (e: any) { console.log(e.name + ": " + e.message, e instanceof TypeError); } };
t(() => x.a.c.d); t(() => x.nope.y); t(() => x.a.b.c.d); t(() => x.a()); t(() => x.a.b.z()); t(() => x.toFixed(1)); t(() => { x.a.q.r = 1; }); t(() => { const [p] = 5 as any; return p; }); t(() => Object.keys(null as any)); t(() => { for (const k of 3 as any) return k; }); t(() => new Map([[1, 2]] as any).size); t(() => { const { z } = null as any; return z; }); t(() => (undefined as any)()); t(() => x["a"]["b"]["c"]); t(() => 1n + (1 as any)); t(() => ({} as any).x?.y.z); t(() => ([1, 2] as any).map(undefined)); t(() => "k" in (3 as any));
