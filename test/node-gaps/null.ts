let left: string | null = null; console.log(left, left === null, left == null, left !== null, !left, left ?? "def", String(left), `${left ?? "x"}`);
function busca(n: number): string | null { return n > 1 ? "si" + n : null; }
const a = busca(1); const b = busca(2); console.log(a, b, a === null, b === null, a?.length, b?.length);
if (b !== null) console.log(b.length); if (a === null) console.log("nulo"); if (!a) console.log("falso");
interface P { nombre: string; madre: string | null; edad?: number } const p: P = { nombre: "x", madre: null }; console.log(p.nombre, p.madre === null, p.edad === undefined);
let u: number | null | undefined = undefined; console.log(u, u === null, u === undefined, u == null); u = null; console.log(u, u === null, u === undefined, u == null); u = 5; console.log(u, u === null, u === undefined, u == null);
function f(x: string | null | undefined): string { if (x === undefined) return "undef"; if (x === null) return "null"; return x.toUpperCase(); } console.log(f(null), f(undefined), f("a"));
const xs: (number | null)[] = [1, null, 3]; console.log(xs, xs.filter((x) => x !== null).length, xs.map((x) => x ?? 0), xs.map((x) => x === null), xs.includes(null), xs.indexOf(null));
console.log(typeof left, typeof u, Number(left), Boolean(left), left || "o", left && "y"); const mm = new Map<string, number | null>(); mm.set("a", null); console.log(mm);
class Nodo { sig: rc<Nodo> | null = null; constructor(public v: number) {} } const n1: rc<Nodo> = new Nodo(1); const n2: rc<Nodo> = new Nodo(2); n1.sig = n2; let cur: rc<Nodo> | null = n1; let s = 0; while (cur !== null) { s += cur.v; cur = cur.sig; } console.log(s, n2.sig === null, n1.sig === null);

let x1: string | null = null; let y1: string | undefined = undefined; const son = (i: string | null, j: string | undefined): boolean => i == j; console.log(son(x1, y1)); const r = left === null ? null : 3; console.log(r);
function g(k: string | null = "def"): string { return k ?? "nulo"; } console.log(g(), g(null), g("z")); const op = busca(0) || null; console.log(op); const cond = s > 100 ? "a" : null; console.log(cond);
