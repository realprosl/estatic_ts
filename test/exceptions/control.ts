// try, finally y bucles anidados, closures, genéricos y clases: igual que en Node.
function boom(m: string): never { throw new Error(m); }
function maybe(n: number): string { if (n % 2 == 1) boom("impar " + n); return "par " + n; }
function nested(n: number): string {
  let out = "";
  for (const k of [0, 1, 2]) {
    try {
      try { out += maybe(k + n) + ";"; if (k == 2) return out + "R"; }
      finally { out += "a" + k + ";"; try { maybe(k); } catch (e) { out += "[" + e.message + "]"; } finally { out += "z;"; } }
    } catch (e) { out += "{" + e.message + "}"; if (n == 5) break; continue; }
    finally { out += "b" + k + ";"; }
    out += "c;";
  }
  return out;
}
console.log(nested(0)); console.log(nested(1)); console.log(nested(5));
function sw(n: number): string { try { switch (n) { case 0: return "cero"; case 1: boom("uno"); break; case 2: break; default: throw new RangeError("mucho"); } return "tras"; } catch (e) { return e.toString(); } finally { console.log("sw", n); } }
for (let i = 0; i < 4; i++) console.log(sw(i));
function clos(): number[] { const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) { try { if (i == 1) throw new Error("x"); fs.push(() => i); } catch { fs.push(() => i * 10); } finally { fs.push(() => i + 100); } } return fs.map((f) => f()); }
console.log(clos());
function gen<T>(x: T, f: (x: T) => T): T { try { return f(x); } catch (e) { console.log("gen", e.message); return x; } finally { const y = (): string => "cierre"; console.log(y()); } }
console.log(gen(3, (x: number): number => x + 1), gen("s", (x: string): string => boom("g")));
class P { v: number; constructor(v: number) { if (v < 0) throw new RangeError("neg"); this.v = v; } }
function mk(v: number): number { try { const p = new P(v); return p.v; } catch (e) { return -100; } }
console.log(mk(3), mk(-3));
interface Cfg { a: string; list: number[]; }
function parse(s: string): Cfg { if (s == "") throw new SyntaxError("vacío"); return { a: s, list: [1, 2, s.length] }; }
let total = 0;
for (const s of ["uno", "", "tres"]) { try { const c = parse(s); total += c.list[2]; console.log(c.a, c.list); } catch (e) { console.log(e.name); } finally { total++; } }
console.log(total);
function rethrow(): void { try { boom("orig"); } catch (e) { if (e instanceof TypeError) return; throw e; } }
try { rethrow(); } catch (e) { console.log("re", e.message); }
function cause(): void { try { boom("base"); } catch (e) { throw new Error("capa", { cause: e }); } }
try { cause(); } catch (e) { console.log(e.message, e.cause === undefined ? "" : e.cause.message); }
const arr: string[] = ["x"]; let str = "a";
function big(xs: string[]): string[] { const ys = xs; try { ys.push("y"); if (ys.length > 1) throw new Error("m"); return ys; } catch (e) { ys.push(e.message); return ys; } finally { console.log("fin big"); } }
console.log(big([...arr]));
while (true) { try { str += "b"; if (str.length > 3) break; continue; } finally { str += "f"; } }
console.log(str);
const f2 = (n: number): number => { try { return n > 1 ? boom("f2") : n; } catch { return -1; } };
console.log(f2(0), f2(3));
function empty(): void { try { } catch (e) { console.log(e.message); } finally { } }
empty();
function ty(e: Error): string { return !(e instanceof Error) ? "no" : e.name; } console.log(ty(new EvalError("q")));
