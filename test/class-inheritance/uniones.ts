class Shape { name: string = "shape"; area(): number { return 0; } }
class Sq extends Shape { constructor(readonly side: number) { super(); this.name = "sq"; } area(): number { return this.side * this.side; } }
class Tall extends Sq { constructor(side: number, readonly h: number) { super(side); } area(): number { return super.area() * this.h; } }
class Other { z: number = 3; }
function kind(x: Shape | Other | string | number | undefined): string {
  if (x === undefined) return "undef"; if (typeof x === "string") return "text " + x; if (typeof x === "number") return "num " + x;
  if (x instanceof Tall) return "tall " + x.h + " " + x.area(); if (x instanceof Sq) return "sq " + x.side; if (x instanceof Shape) return "shape " + x.area(); return "other " + x.z; }
const xs: (Shape | Other | string | number | undefined)[] = [new Shape(), new Sq(2), new Tall(2, 5), new Other(), "a", 4, undefined]; for (const x of xs) console.log(kind(x));
function pick(n: number): Sq | undefined { return n > 0 ? new Tall(n, n) : undefined; }
const s: Shape | undefined = pick(3); console.log(s?.area() ?? -1, pick(0)?.area() ?? -1); let cur: Shape = new Sq(1); cur = new Tall(1, 2); if (cur instanceof Sq && cur.side === 1) console.log(cur.area());
const [a, b] = [new Sq(4), new Tall(1, 1)]; console.log(a.side, b.h); const mixed = [new Sq(1), new Tall(2, 2), new Shape()]; console.log(mixed.length, mixed.map((m) => m.area()), mixed.filter((m) => m instanceof Sq).length, mixed.find((m) => m.area() > 5)?.name);
const both: (Sq | Other)[] = [new Tall(3, 3), new Other()]; for (const x of both) console.log(x instanceof Shape, x);
const same: Shape = mixed[0]; console.log(same === mixed[0], mixed.includes(same), new Set<Shape>([same, mixed[0], mixed[1]]).size);
function maybe(x: Shape | undefined): string { if (x instanceof Tall) return "tall " + x.h; if (x instanceof Sq) return "sq " + x.side; return x === undefined ? "nada" : x.name; }
console.log(maybe(new Tall(1, 6)), maybe(new Sq(3)), maybe(new Shape()), maybe(undefined));
class Dual extends Shape { inner: Shape | undefined = new Tall(2, 2); see(): number { const i = this.inner; return i instanceof Tall ? i.h : -1; } } console.log(new Dual().see(), new Dual().inner instanceof Sq);
