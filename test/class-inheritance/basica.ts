// Campos y métodos heredados, varios niveles, orden de construcción y despacho dinámico.
class Animal {
  legs: number = 4; tags: string[] = [];
  constructor(public name: string) { console.log("Animal", this.name, this.legs); this.describe(); }
  sound(): string { return "..."; }
  describe(): void { console.log(this.name + " dice " + this.sound()); }
  rename(name: string): this { this.name = name; return this; }
}
class Dog extends Animal {
  tricks: string[] = ["sit"];
  constructor(name: string, readonly breed: string) { super(name + "!"); console.log("Dog", this.breed, this.tricks.length); this.tags.push("dog"); }
  override sound(): string { return "guau"; }
  learn(trick: string): this { this.tricks.push(trick); return this; }
}
class Puppy extends Dog {
  age: number = 1;
  sound(): string { return super.sound() + " (flojito)"; }
  describe(): void { super.describe(); console.log("es un cachorro"); }
}
class Fish extends Animal { legs: number = 0; }
const a = new Animal("Cosa"); const d = new Dog("Toby", "galgo"); const p = new Puppy("Rex", "pug"); const f = new Fish("Nemo");
const all: Animal[] = [a, d, p, f];
for (const x of all) { x.describe(); console.log(x.legs, x instanceof Dog, x instanceof Puppy, x instanceof Animal); }
p.learn("roll").rename("Max").learn("jump");
console.log(p, d);
console.log(all);
console.log(JSON.stringify(p));
console.log(all[1] === d, all.indexOf(p));
function first(x: Animal): string { if (x instanceof Puppy) return "cachorro de " + x.age; if (x instanceof Dog) return "perro " + x.breed; return "animal " + x.name; }
for (const x of all) console.log(first(x));
const q = all[2] as Puppy; q.age = 7; console.log(p.age);
