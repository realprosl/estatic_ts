// rc de clases e interfaces: el mismo objeto visto con varios tipos.
interface Named { name: string; }
interface Animal extends Named { legs?: number; grow(): void; age(): number; }
interface Point { x: number; y: number; tags: rc<string[]>; next?: rc<Point>; }
class Dog { name: string = "Toby"; years: number = 1; legs: number | undefined = 4; grow(): void { this.years++; } age(): number { return this.years; } bark(): string { return "guau" + this.years; } }
class Bird { name: string; years: number = 0; constructor(name: string) { this.name = name; } grow(): void { this.years += 10; } age(): number { return this.years; } }
class Pixel { x: number = 1; y: number = 2; tags: rc<string[]> = ["p"]; color: string = "rojo"; }
function rename(n: rc<Named>, to: string): void { n.name = to; }
function grow(a: rc<Animal>): void { a.grow(); a.grow(); }
const dog: rc<Dog> = new Dog(); const bird: rc<Bird> = new Bird("Pío");
rename(dog, "Rex"); grow(dog); grow(bird); console.log(dog.name, dog.years, bird.years);
const all: rc<Animal>[] = [dog, bird, new Dog()]; for (const a of all) a.grow(); console.log(all.map((a: rc<Animal>) => a.age()).join(","), dog.years);
const named: rc<Named> = all[0]; console.log(all[0] === dog, named === all[0], dog === named, all[1] === all[0], all[2] === dog); rename(named, "Luna"); console.log(dog.name, all[0].name, all[0].legs ?? 0, all[1].legs ?? 0);
for (const a of all) { if (a instanceof Dog) { a.years = 100; const d: rc<Dog> = a; console.log(d.bark(), d === dog); } else console.log("no", a.name); }
console.log(dog.years, all[2].age());
const p: rc<Point> = { x: 1, y: 2, tags: ["a"] }; const q: rc<Point> = { x: 5, y: 6, tags: p.tags, next: p }; const px: rc<Pixel> = new Pixel();
q.tags.push("b"); if (q.next !== undefined) q.next.x = 50; console.log(p.tags.join(), p.x, q.next === p, q === p);
function shift(at: rc<Point>, by: number): rc<Point> { at.x += by; at.tags.push("m" + by); return at; }
const moved = shift(px, 9); moved.y = 77; console.log(px.x, px.y, px.tags.join(), moved === px); q.next = px; if (q.next !== undefined) q.next.x = 3; console.log(px.x);
const seen = new Map<rc<Animal>, string>(); seen.set(dog, "perro"); seen.set(bird, "ave"); console.log(seen.get(all[0]) ?? "-", seen.get(all[1]) ?? "-", seen.get(all[2]) ?? "-", seen.size, seen.has(dog));
const set = new Set<rc<Point>>(); set.add(p); set.add(px); set.add(px); set.add(p); console.log(set.size, set.has(q), all.indexOf(bird), all.includes(new Dog()));
