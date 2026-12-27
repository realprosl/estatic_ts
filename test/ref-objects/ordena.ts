class T { p: number; n: string; constructor(p: number, n: string) { this.p = p; this.n = n; } }
const xs = [new T(3, "c"), new T(1, "a"), new T(2, "b")]; const ys = xs.sort((a: T, b: T): number => a.p - b.p); console.log(ys === xs, xs.map((t: T): string => t.n).join("")); ys.reverse(); console.log(xs[0].n);
const zs = xs.slice(0); zs[0].n = "Z"; console.log(xs[0].n, zs === xs); const cc = xs.concat(zs); console.log(cc.length, cc[0] === cc[3]);
const m2: number[][] = [[1, 2], [3]]; const fila = m2[0]; fila.push(9); console.log(m2[0].length, m2.map((r: number[]): number => r.length).join(",")); const g: number[][] = []; for (let i = 0; i < 2; i++) { const row: number[] = []; for (let j = 0; j < 2; j++) row.push(i * j); g.push(row); } g[1][1] = 5; console.log(g); console.log(m2.flat().join(" "));
const por = xs.reduce((m: Map<string, T[]>, t: T): Map<string, T[]> => { const k = t.p > 1 ? "alto" : "bajo"; const l = m.get(k); if (l) l.push(t); else m.set(k, [t]); return m; }, new Map<string, T[]>()); console.log(por.size, por.get("alto")!.length);
const tup: [number, string] = [1, "x"]; const tup2 = tup; tup2[0] = 6; console.log(tup[0]);
const vacio: T[] = []; const relleno = [9, 9, 9].fill(0); relleno[1] = 4; console.log(relleno.join(), vacio.length);
