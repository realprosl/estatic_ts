const m = new Map<string, Set<string>>();
m.set("a", new Set());
const p = new Map<string, number[]>(); p.set("a", []);
for (const v of p.get("b") ?? []) console.log(v);
function f(s: Set<string>): number { return s.size; }
console.log(f(new Set()), m.size);
class G<T> { e = new Map<T, Set<T>>(); a(x: T): void { this.e.set(x, new Set()); } }
new G<string>().a("x");
class H<T> { e = new Map<string, Set<T>>(); l = new Map<string, T[]>(); a(k: string, x: T): void { if (!this.e.has(k)) this.e.set(k, new Set()); this.e.get(k)!.add(x); this.l.set(k, []); } n(k: string): number { let c = 0; for (const x of this.e.get(k) ?? []) c++; return c; } }
const h = new H<number>(); h.a("x", 1); h.a("x", 2); console.log(h.n("x"), h.n("y"), h.l.get("x"));
class T1 { v = 0; async go(ms: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, ms)); this.v += ms; return this.v; } }
const t = new T1(); const ps = [3, 1].map((n) => t.go(n)); console.log(await Promise.all(ps), t.v); const pend = new T1().go(2); console.log(await pend);
const bad = (): Promise<number> => Promise.reject(new Error("no")); const st = await Promise.allSettled([t.go(1), bad()]); for (const r of st) if (r.status === "fulfilled") console.log(r.value); else console.log(r.status, r.reason.message);
