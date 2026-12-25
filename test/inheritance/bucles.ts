// for…of, callbacks y Map con métodos de interfaz: ninguna clase escribe implements.
interface Job { id: number; run(n: number): string; }
interface Named { name(): string; }
class Add { id: number = 1; constructor(readonly by: number) { } run(n: number): string { return "+" + (n + this.by); } name(): string { return "add"; } }
class Twice { id: number = 2; run(n: number): string { return "x" + n * 2; } }
const factor = 3;
const jobs: Job[] = [new Add(5), new Twice()];
let total = 0;
for (const j of jobs) { total += j.id; console.log(j.run(2), total); }
for (let i = 0; i < 2; i++) for (const j of jobs) if (j.run(i).length > 2) console.log(i, j.id);
console.log(jobs.filter((j: Job) => j.run(1).startsWith("x")).length, jobs.map((j: Job) => j.run(4)).join(" "));
function all(list: Job[]): string { let text = ""; for (const j of list) text += j.run(1) + ";"; return text; }
console.log(all(jobs));
const table = new Map<string, Job>(); table.set("a", new Add(1)); table.set("b", new Twice());
for (const [key, j] of table) console.log(key, j.run(3));
table.forEach((j: Job) => { console.log(j.run(9)); });
const names: Named[] = [new Add(1)]; for (const n of names) console.log(n.name());
interface Shape<T> { value: T; area(): number; same(o: T): boolean; }
class Sq<T> { constructor(public value: T, readonly side: number) { } area(): number { return this.side * this.side; } same(o: T): boolean { return this.value == o; } }
class Pt { value: string = "p"; area(): number { return 0; } same(o: string): boolean { return o == "p"; } }
const shapes: Shape<string>[] = [new Sq<string>("q", 2), new Pt()];
let area = 0; for (const s of shapes) { area += s.area(); console.log(s.value, s.same("p")); } console.log(area);
const errors: Error[] = [new Error("a"), new TypeError("b")]; for (const e of errors) console.log(e.toString());
interface Pair<A, B> { first(): A; second(): B; each(f: (a: A) => void): void; }
class Swap<X, Y> { constructor(readonly x: X, readonly y: Y) { } first(): Y { return this.y; } second(): X { return this.x; } each(f: (a: Y) => void): void { f(this.y); } }
class Both { first(): number { return 1; } second(): string { return "b"; } each(f: (a: number) => void): void { for (let i = 0; i < 2; i++) f(i); } }
const pairs: Pair<number, string>[] = [new Swap<string, number>("s", 7), new Both()];
let seen = 0; let calls = 0;
class Count { hits: number = 0; hit(): number { calls++; this.hits++; return this.hits; } }
interface Hit { hit(): number; }
const hits: Hit[] = [new Count(), new Count()];
for (const p of pairs) console.log(p.first(), p.second());
for (let i = 0; i < pairs.length; i++) { const p = pairs[i]; p.each((n: number) => { seen += n; }); }
for (let i = 0; i < hits.length; i++) { hits[i].hit(); } for (const h of hits) console.log(h.hit(), calls);
console.log(seen, calls);
