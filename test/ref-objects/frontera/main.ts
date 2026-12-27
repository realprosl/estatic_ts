import { Acc, doubleAll, sumArea, one, each, build, origin, norm, Box, table, Point } from "lib/index";
class Sq { side: number; constructor(s: number) { this.side = s; } area(): number { return this.side * this.side; } }
const a = new Acc(); const b = a; b.add("hola"); b.add("x"); console.log(a.total, a.items.length, a.first(), a === b);
a.items.push("directo"); console.log(b.items.length); const xs = [1, 2]; const ys = doubleAll(xs); ys.push(9); const zs = ys; zs.push(1); console.log(xs.length, ys.join(","));
const sqs = [new Sq(2), new Sq(3)]; console.log(sumArea(sqs), one(sqs[0])); each(sqs, (s: Sq): void => { s.side = 5; }); console.log(sqs[0].side);
console.log(build((l: number[]): number => { const m = l; m.push(10); return l.length; }));
const p = origin(); const q = p; q.x = 3; console.log(p.x, norm(p), norm({ x: 1, y: 2 })); const bx = new Box<Sq>(sqs[0]); bx.get().side = 8; console.log(sqs[0].side, bx.value === sqs[0]); const by = bx; by.set(sqs[1]); console.log(bx.value.side);
const t = table(); const l = t.get("a"); if (l !== undefined) l.push(2); console.log(t.get("a")!.length); const pts: Point[] = [p, q]; pts[0].y = 4; console.log(q.y, norm(pts[1]));
