class P { constructor(public n: number) {} }
const xs = [1, 2]; const q: number[] = [0]; q.push(...xs); q.push(9, ...xs, 8); q.unshift(...xs); console.log(q, q.push(...[]));
const a = new P(1); const ps: P[] = []; ps.push(...[a, new P(2)]); ps[0].n = 7; console.log(a.n, ps.length); const s = new Set([5, 6]); q.push(...s); console.log(q.slice(-2));
