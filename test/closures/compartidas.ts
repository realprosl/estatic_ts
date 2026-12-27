// Closures que sobreviven a su función y comparten con ella lo que modifican.
function counter(): () => number { let n = 0; return () => ++n; }
const c1 = counter(); const c2 = counter(); console.log(c1(), c1(), c2(), c1());
class Pack { constructor(readonly inc: (by: number) => void, readonly get: () => number, readonly list: () => string) { } }
function pack(start: number): Pack { let total = start; const log: string[] = []; const p = new Pack((by: number) => { total += by; log.push("+" + by); }, () => total, () => log.join("")); total = total + 100; log.push("i"); return p; }
const p = pack(1); p.inc(2); p.inc(3); const q = p; q.inc(4); console.log(p.get(), q.get(), p.list()); console.log(pack(5).get());
function param(n: number, s: string): () => string { return () => { n--; s += "" + n; return s; }; } const d = param(5, "x"); d(); console.log(d(), param(1, "")());
function many(): (() => number)[] { const fs: (() => number)[] = []; for (let i = 0; i < 3; i++) { let k = i * 10; fs.push(() => { k++; i += 100; return k + i; }); } return fs; } const fs = many(); console.log(fs[0](), fs[0](), fs[1](), fs[2]());
function each(l: number[]): (() => number)[] { const out: (() => number)[] = []; for (const x of l) { let acc = x; out.push(() => { acc += x; return acc; }); } return out; } for (const f of each([1, 2, 3])) { f(); console.log(f()); }
function nested(): () => () => number { let n = 0; return () => { n++; let m = 0; return () => { m++; n += 10; return n * 100 + m; }; }; } const o = nested(); const i1 = o(); i1(); const i2 = o(); console.log(i1(), i2(), i1());
function memo(f: (n: number) => number): (n: number) => number { const cache = new Map<number, number>(); let hits = 0; return (n: number) => { const c = cache.get(n); if (c !== undefined) { hits++; return c + hits * 1000; } const v = f(n); cache.set(n, v); return v; }; } const sq = memo((n: number) => n * n); console.log(sq(4), sq(5), sq(4), sq(4));
let saved: (() => number) | undefined = undefined; function keep(): void { let z = 1; saved = () => { z *= 2; return z; }; z = 5; } keep(); console.log(saved!(), saved!());
function once(f: () => void): () => void { let done = false; return () => { if (done) return; done = true; f(); }; } const o1 = once(() => { console.log("una vez"); }); o1(); o1();
function gen(): () => string { let left: string | undefined = "a"; let arr: string[] = []; return () => { if (left !== undefined) { arr.push(left); left = arr.length > 2 ? undefined : arr[arr.length - 1] + "b"; } return arr.join("-"); }; } const g = gen(); g(); g(); g(); g(); console.log(g());
function sorter(): (n: number) => number[] { const xs: number[] = []; return (n: number) => { xs.push(n); xs.sort((a: number, b: number) => b - a); return xs; }; } const so = sorter(); so(1); const got = so(3); console.log(got.join(), so(2).join());
function rec(n: number): number { const fact = (k: number): number => k <= 1 ? 1 : k * fact(k - 1); const even = (k: number): boolean => k == 0 ? true : odd(k - 1); const odd = (k: number): boolean => k == 0 ? false : even(k - 1); return fact(n) + (even(n) ? 0.5 : 0); } console.log(rec(5), rec(4));
function walk(): number { let seen = 0; const visit = (d: number): void => { seen++; if (d > 0) { visit(d - 1); visit(d - 1); } }; for (let i = 0; i < 2; i++) { const inner = (k: number): void => { if (k > 0) { seen += 100; inner(k - 1); } }; inner(2); } visit(3); return seen; } console.log(walk());
function maker(): (n: number) => number { let calls = 0; const fib = (n: number): number => { calls++; return n < 2 ? n : fib(n - 1) + fib(n - 2); }; return (n: number) => fib(n) * 1000 + calls; } const mk = maker(); console.log(mk(5), mk(5));
function walk2(): number { let seen = 0; const visit = (d: number): void => { seen++; if (d > 0) { visit(d - 1); visit(d - 1); } }; const other = (): void => { seen += 5; }; other(); visit(3); return seen; } console.log(walk2());
function g1(): number { let n = 0; const inc = (): void => { n++; }; const dec = (): void => { n--; }; inc(); dec(); inc(); return n; } console.log(g1());
function g3(): number { let n = 0; const inc = (): void => { n++; }; inc(); n = 10; inc(); return n; } console.log(g3());
function f0(): () => number { let n = 0; function g(): number { n += 1; return n; } return g; } const a0 = f0(); a0(); console.log(a0());
function h(): number { let n = 0; function up(): void { n++; if (n < 4) up(); } function twice(): void { up(); n = n * 2; } twice(); up(); return n; } console.log(h());
function order(): () => string { function show(): string { return late + n; } let late = "x"; let n = 1; const add = (): void => { n++; }; add(); add(); return show; } console.log(order()());
