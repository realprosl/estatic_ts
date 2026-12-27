// Interfaces estructurales: la hija las cumple con lo suyo y lo heredado, sin implements.
interface Named { name: string; }
interface Runner { run(times: number): string; name: string; }
interface Full extends Runner { stop(): void; speed?: number; }
class A { name: string = "a"; run(times: number): string { return this.name + times; } }
class B extends A { stop(): void { console.log("stop", this.name); } }
class C extends B implements Full { speed: number = 9; name: string = "c"; run(times: number): string { return "C" + super.run(times + 1); } }
function go(r: Runner): string { return r.run(2); }
function end(f: Full): void { f.stop(); console.log(f.speed ?? -1); }
const as: A[] = [new A(), new B(), new C()]; const rs: Runner[] = as; const ns: Named[] = as;
for (const r of rs) console.log(go(r), r instanceof C, r instanceof B);
for (const n of ns) { n.name += "!"; } console.log(as.map((x) => x.name));
end(new B()); end(new C());
const make: () => A = () => new C(); console.log(make().run(1));
const fs: (() => B)[] = [() => new B(), () => new C()]; const gs: (() => A)[] = fs; for (const g of gs) console.log(g().run(0));
const u: A | string = as.length > 2 ? new C() : "nada"; if (u instanceof B) { u.stop(); } else console.log("no");
const m = new Map<string, A>(); m.set("x", new B()); m.set("y", new C()); for (const [k, v] of m) console.log(k, v.run(5), v);
const s = new Set<A>(as); console.log(s.size, s.has(as[1]));
const copy: { name: string; speed: number; more: boolean } = { ...new C(), more: true }; console.log(copy);
const { name, speed } = new C(); console.log(name, speed);
class Holder { a: A = new C(); list: A[] = [new B()]; maybe: A | undefined = undefined; }
const h = new Holder(); h.maybe = new B(); console.log(h, h.maybe?.run(3), h.a instanceof C);
