let x: number | undefined = undefined; x ??= 5; console.log(x); let y = 0; y ||= 4; console.log(y); y &&= 9; console.log(y);
function k(v: string | null | undefined): number { switch (v) { case null: return 1; case undefined: return 2; case "a": return 3; default: return 4; } }
console.log(k(null), k(undefined), k("a"), k("b"));
console.log(null); console.log("a", null, undefined);
class Cache { m: Map<string, number[]> = new Map(); o: { a?: number; s: string } = { s: "" }; add(k: string, n: number): void { let l = this.m.get(k); l ??= []; l.push(n); this.m.set(k, l); } }
const cache = new Cache(); cache.add("a", 1); cache.add("a", 2); console.log(cache.m.get("a")?.[1], cache.m.get("b")?.[0]); cache.o.a ??= 4; cache.o.a ??= 5; cache.o.s ||= "d"; console.log(cache.o.a, cache.o.s); const arr: (number | undefined)[] = [undefined, 2]; arr[0] ??= 7; arr[1] ??= 8; console.log(arr);
const s: string | undefined = "hola"; console.log(s?.[1]); const mm: Record<string, number> | undefined = { a: 1 }; console.log(mm?.["a"]); let i = 5; const xs: number[] | undefined = [1]; console.log(xs?.[i], xs?.[-1]); let ok = true; ok &&= i > 9; console.log(ok);
type K1 = "a" | "b" | null; function f(k: K1): string { switch (k) { case "a": return "A"; case "b": return "B"; case null: return "nada"; } } console.log(f("a"), f(null));
function h(x: { t: number | undefined }): number { switch (x.t) { case undefined: return -1; case 1: return x.t + 1; default: return x.t * 2; } } console.log(h({ t: undefined }), h({ t: 1 }), h({ t: 5 }));
function* g(): Generator<number> { yield 1; yield 2; yield 3; } const it = g(); for (const v of it) { if (v == 1) continue; break; } console.log(it.next()); function first(it: Generator<number>): number { for (const v of it) return v; return 0; } const i2 = g(); console.log(first(i2), i2.next().done);
