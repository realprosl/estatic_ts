type A = { a: number } & {
  b?: string;
};
const v: A = { a: 1, b: "x" }; delete v.b; console.log(v, v.b === undefined);
interface T { get n(): number; set n(v: number); get solo(): string }
class TT { n = 1; readonly solo = "s"; } const t: T = new TT(); t.n = 4; console.log(t.n, t.solo);
class Defer<R> { private fin!: (r: R) => void; readonly p: Promise<R>; constructor() { this.p = new Promise<R>((ok) => { this.fin = ok; }); } listo(r: R): void { this.fin(r); } }
const df = new Defer<number>(); df.listo(5); async function esp(): Promise<void> { console.log("listo", await df.p); } esp();
function dir(d: 1 | -1): number { return d * 2; } console.log(dir(-1));
class Cnt { n!: number; ini(): void { this.n = 1; } mas(): number { this.n += 2; this.n++; return this.n; } } const cn = new Cnt(); cn.ini(); console.log(cn.mas(), cn);
const uno = 1; const cfg = { a: uno, b: [], c: "k" } as const; console.log(cfg.a, cfg.c);
