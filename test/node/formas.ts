abstract class Shape { constructor(readonly name: string) {} abstract area(): number; describe() { return `${this.name}: ${this.area().toFixed(2)}`; } }
class Circle extends Shape { constructor(private r: number) { super("círculo"); } area() { return Math.PI * this.r ** 2; } }
class Rect extends Shape { constructor(protected w: number, protected h: number, name = "rectángulo") { super(name); } area() { return this.w * this.h; } }
class Square extends Rect { constructor(s: number) { super(s, s, "cuadrado"); } override describe() { return super.describe() + ` (lado ${this.w})`; } }
const shapes: Shape[] = [new Circle(1), new Rect(2, 3), new Square(4)];
for (const s of shapes) console.log(s.describe(), s instanceof Rect, s instanceof Shape);
console.log(shapes.reduce((t, s) => t + s.area(), 0).toFixed(3));
