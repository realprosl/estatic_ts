interface Shape { kind: string; area(): number }
class Sq implements Shape { kind = "sq"; constructor(public s: number) {} area() { return this.s * this.s; } }
class Ci { kind = "ci"; constructor(public r: number) {} area() { return Math.round(this.r * 3); } toString() { return "Ci(" + this.r + ")"; } }
const shapes: any[] = [new Sq(2), new Ci(1)]; let t = 0; for (const s of shapes) { t += s.area(); console.log(s.kind, `${s}`); } console.log(t);
const one: Shape = shapes[1]; console.log(one.area(), one === shapes[1]);
function call(f: any, ...a: any[]) { return f(...a); } console.log(call((x: number, y: number) => x * y, 3, 4), call((a: number, b: number) => Math.max(a, b), 1, 2));
function pick<T>(xs: T[], f: (x: T) => boolean): T[] { return xs.filter(f); } console.log(pick(shapes, s => s.kind === "ci").length);
const m: any = { v: 2, f: (n: number) => n + 1 }; console.log(m.f(2), m);
function curry(fn: any) { return (a: any) => (b: any) => fn(a, b); } console.log(curry((a: number, b: number) => a - b)(5)(3));
const memo = (fn: (...a: any[]) => any) => { const seen: Record<string, any> = {}; return (...a: any[]) => { const k = JSON.stringify(a); if (!(k in seen)) { seen[k] = fn(...a); console.log("calc", k); } return seen[k]; }; };
const sq = memo((n: number) => n * n); console.log(sq(4), sq(4), sq(5));
const x: any = [[1, 2], [3]]; console.log(x.flat(), x[0][1], x[5], x[1].length, x.some((r: any) => r.length > 1));
const s: any = "a-b"; console.log(s.split("-").reverse().join("+"), s[0], s.includes("b"), s.replace("a", "z"), s.length);
const w: string = s; const q: number = x[0][0]; console.log(w + q);
