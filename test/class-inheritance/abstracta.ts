abstract class Shape {
  abstract readonly kind: string;
  protected scale: number = 1;
  constructor(protected readonly label: string) {}
  abstract area(): number;
  protected abstract unit(): string;
  grow(by: number): this { this.scale *= by; return this; }
  toString(): string { return `${this.label}[${this.kind}] ${Math.round(this.area() * this.scale * 100)}${this.unit()}`; }
  static compare(a: Shape, b: Shape): number { return a.area() - b.area(); }
  static count: number = 3;
}
class Circle extends Shape {
  readonly kind: string = "circle";
  constructor(private r: number) { super("c" + r); }
  area(): number { return Math.PI * this.r ** 2; }
  protected unit(): string { return "cm2"; }
}
abstract class Poly extends Shape {
  abstract sides(): number;
  protected unit(): string { return "m2/" + this.sides(); }
}
class Rect extends Poly {
  readonly kind: string = "rect";
  constructor(protected w: number, protected h: number, label: string = "r") { super(label); }
  area(): number { return this.w * this.h; }
  sides(): number { return 4; }
}
class Square extends Rect {
  constructor(side: number) { super(side, side, "s"); }
  override toString(): string { return "<" + super.toString() + ">"; }
}
const shapes: Shape[] = [new Rect(2, 5), new Circle(1), new Square(3)];
for (const s of shapes) console.log(s.toString());
shapes.sort(Shape.compare); console.log(shapes.map((s) => s.kind).join());
console.log(Math.round(shapes.reduce((n, s) => n + s.area(), 0)));
console.log(new Square(2).grow(3).toString(), Rect.count, Square.compare(new Square(1), new Square(2)));
const byKind = new Map<string, Shape>(); for (const s of shapes) byKind.set(s.kind, s);
console.log(byKind.size, byKind.get("rect")?.area(), byKind.get("circle") instanceof Circle);
