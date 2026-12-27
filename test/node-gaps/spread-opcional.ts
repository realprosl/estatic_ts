interface O { a?: number; b?: string; c?: number[] }
const d: O = { a: 1, b: "x", c: [1] }; const e: O = { b: "y" }; const f: O = {}; const r = { ...d, ...e, ...f, a: 9 }; console.log(r.a, r.b, r.c); const s: O = { ...e, ...d, ...f }; console.log(s.b, s.a, s.c);
interface C { host: string; port: number; tls: { on: boolean } } const base: C = { host: "h", port: 1, tls: { on: false } };
function mk(over: Partial<C> = {}): C { return { ...base, ...over }; } const z = mk({ port: 2 }); console.log(z.host, z.port, z.tls.on, mk().port, mk({ tls: { on: true }, host: "q" }).tls.on);
interface C1 { name: string; port?: number; n: number }
interface O1 { name?: string; port?: number; extra?: boolean }
const a1: C1 = { name: "a", n: 1, port: 3 }; const b1: O1 = { port: 4 };
const r1 = { ...a1, ...b1 }; console.log(r1.name, r1.port, r1.n);
const p1: Partial<C1> = { n: 7 }; const q1: C1 = { ...a1, ...p1 }; console.log(q1.name, q1.n);
