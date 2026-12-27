const r: Record<string, number[]> = {}; (r["a"] ??= []).push(1); (r["a"] ??= []).push(2); console.log(r["a"]);
let x: number[] | undefined = undefined; const y = (x ??= [1]); y.push(3); console.log(y, x);
let n: number | undefined = undefined; const m = (n ??= 4) + 1; console.log(n, m);
r["a"] = []; r["a"]!.push(1); r["a"].push(2); console.log(r["a"]);
const qq = (r["b"] = [])!; qq.push(1); console.log(r);
const words = ["a", "bb", "cc", "d"]; const by: Record<number, string[]> = {}; const count: Record<string, number> = {};
for (const w of words) { if (!by[w.length]) by[w.length] = []; by[w.length].push(w); count[w[0]] = (count[w[0]] || 0) + 1; }
console.log(by, count, by[2][1], by[2].length); const first: string[] = by[1]; first.push("z"); console.log(by[1], by[9], by[9]?.length);
