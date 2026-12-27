class Base { id: number = 0; tag(): string { return "base"; } static make(n: number): Base { const b = new Base(); b.id = n; return b; } }
class Kid extends Base { tag(): string { return "kid" + this.id; } }
interface Tagged { tag(): string; } interface HasId { id: number; tag(): string; }
function mk(k: boolean): Base { return k ? new Kid() : Base.make(4); } const t: Tagged = mk(true); const i: HasId = mk(false); i.id = 8; console.log(t.tag(), i.tag(), i.id);
const arr: Tagged[] = [mk(true)]; for (const a of arr) console.log(a.tag(), a instanceof Kid, a instanceof Base);
const m = new Map<Base, string>(); const k = new Kid(); m.set(k, "k"); console.log(m.get(k), m.has(new Kid())); let o: Base | null = k; if (o !== null && o instanceof Kid) console.log(o.tag()); o = null; console.log(o === null);
const tup: [Base, number] = [k, 1]; tup[0].id = 5; console.log(k.id, tup[0].tag()); const rec: { b: Base } = { b: new Kid() }; rec.b.id = 3; console.log(rec.b.tag(), rec);
function* gen(): Generator<Base> { yield new Kid(); yield new Base(); } for (const g of gen()) console.log(g.tag()); const w = (b: Base): string => b.tag(); const g2: (k: Kid) => string = w; console.log(g2(k)); const sw = k as Base; console.log((sw as Kid).tag(), sw === k);
class Leaf extends Kid { } console.log([new Leaf(), new Kid()].map((x) => x.tag()).join(), new Leaf()); const opt = xs(2)?.tag(); console.log(opt); function xs(n: number): Base | undefined { return n > 1 ? new Leaf() : undefined; }
