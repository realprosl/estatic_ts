// rc de objetos literales, uniones y cadenas de interfaces.
interface A { kind: "a"; n: number; } interface B { kind: "b"; s: string; }
type U = rc<A> | rc<B>;
function up(u: U): void { if (u.kind === "a") u.n++; else u.s += "!"; }
const a: rc<A> = { kind: "a", n: 1 }; const b: rc<B> = { kind: "b", s: "x" }; const us: U[] = [a, b]; for (const u of us) up(u); up(a); console.log(a.n, b.s);
interface Base { id: number; note?: string; } interface Mid extends Base { mid: string; } interface Top extends Mid { top: boolean; }
function touch(x: rc<Base>): rc<Base> { x.id += 1; return x; } const t: rc<Top> = { id: 1, mid: "m", top: true }; const t2 = touch(t); touch(t2); console.log(t.id, t2 === t); const mid: rc<Mid> = t; const base: rc<Base> = mid; base.id = 40; console.log(t.id, mid.id, base === t, base.note ?? "-"); base.note = "hola"; console.log(t.note ?? "-", mid.note ?? "-");
class Box<T> { constructor(public value: T) { } } interface Holder<T> { value: T; } function set(h: rc<Holder<number>>, v: number): void { h.value = v; } const bx: rc<Box<number>> = new Box<number>(1); set(bx, 8); console.log(bx.value);
const maybe: rc<Base> | undefined = t; console.log(maybe?.id ?? 0); function opt(b?: rc<Base>): number { return b === undefined ? -1 : b.id; } console.log(opt(), opt(t), opt({ id: 3 }), opt(mid));
const fs: ((b: rc<Base>) => void)[] = [(b: rc<Base>) => { b.id = 0; }]; fs[0](t); console.log(t.id);
let v: rc<Base> = t; v = { id: 7 }; console.log(v.id, t.id, v === base); v = mid; console.log(v === t);
