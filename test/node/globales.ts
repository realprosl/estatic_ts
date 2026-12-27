const lista = [1, 2, 3, 4]; const otra = lista; lista.length = 2; console.log(lista, otra.length); otra.length = 0; console.log(lista);
class P { xs: string[] = ["a", "b"]; corta(n: number): void { this.xs.length = n; } } const pp = new P(); pp.corta(1); console.log(pp.xs);
const año = 3; const ñ = { cañón: año, 日本: "jp" }; console.log(año + ñ.cañón, ñ.日本, ñ); class Año { mês = 1; día(): number { return this.mês; } } console.log(new Año(), new Año().día());
const { a, b = 2 } = { a: 1 }; console.log(a, b);
console.log("Ñandú café".normalize("NFD").length > 10, "Ñandú".normalize("NFD").normalize("NFC") === "Ñandú", [..."aéb"].length, "héllo".split("").reverse().join(""));
for (const c of "ñu") console.log(c);
const d = new Date(Date.UTC(2024, 0, 5, 1, 2, 3)); const e = new Date(d); e.setUTCDate(9); console.log(d, { d }, [e], JSON.stringify({ d }), e > d, +e - +d, `${d.getTime()}`);
const w = structuredClone({ a: [1, 2], b: { c: "x" } }); w.b.c = "y"; console.log(w);
const u = new URL("/a/../b c?x=1&y=dos+tres#h", "http://user@Ejemplo.com:80/z/w"); console.log(u.href, u.host, u.pathname, u.search, u.hash, u.searchParams.get("y"), u.origin);
u.searchParams.set("x", "ñ &"); console.log(u.toString(), [...u.searchParams], new URLSearchParams("q=a b").toString());
try { new URL("nada"); } catch (err) { console.log((err as Error).message); }
class V { constructor(readonly n: number) {} toString(): string { return `V(${this.n})`; } } class N { constructor(readonly n: number) {} valueOf(): number { return this.n; } }
console.log(`${new V(1)}`, "a" + new V(2), String(new V(3)), +new N(4), new N(5) > new N(4), new N(1) + 2);
const COL = ["r", "g"] as const; type Col = (typeof COL)[number]; const es = (s: string): s is Col => (COL as readonly string[]).includes(s); const cs: string = "g"; if (es(cs)) { const z: Col = cs; console.log(z, COL.length, COL.map((q) => q + q)); }
function get<T, K extends keyof T>(o: T, k: K): T[K] { return o[k]; } console.log(get({ a: 1, b: "x" }, "b"), get({ a: 1, b: "x" }, "a") + 1);
const oyentes = new Set<() => void>(); const f1 = () => console.log("f1"); oyentes.add(f1); oyentes.add(f1); console.log(oyentes.size); oyentes.forEach((f) => f()); oyentes.delete(f1); console.log(oyentes.size);
const mixto: (string | undefined)[] = ["a", undefined, "b"]; const llenos = mixto.filter((v): v is string => v !== undefined); console.log(llenos.map((v) => v.toUpperCase()));
const fa = (x: number, y?: number) => x + (y ?? 10); console.log(fa(1), fa(1, 2)); const va = (...xs: number[]) => xs.length; console.log(va(), va(1, 2, 3));
enum E { A = "a", B = "b" } console.log(Object.values(E), Object.keys(E), Object.entries({ p: 1, q: "s" }));
console.log(Object.fromEntries([["k", 1], ["j", 2]]), Object.assign({}, { a: 1 }, { b: 2 }), Math.trunc(-1.5), Math.hypot(3, 4), Math.max(1, 5));
let q1 = [1, 2]; let q2 = 0; [q2, q1[0]] = [q1[1], 9]; console.log(q2, q1); let k1 = "", k2 = 0; ({ k1, k2 } = { k1: "z", k2: 3 }); console.log(k1, k2);
