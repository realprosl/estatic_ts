// Interfaces: extends, y clases que las cumplen sin decirlo (como en Go).
interface Named { name: string; }
interface Animal extends Named { sound(): string; legs?: number; }
interface Pet<T> extends Animal { owner: T; call(who: T, times?: number): string; }
interface Both extends Named, Sized { extra: boolean; }
interface Sized { size: number; }
// Ninguna de estas clases dice qué cumple.
class Dog { name: string = "Toby"; legs: number | undefined = 4; owner: string = "Ana"; sound(): string { return "guau"; } call(who: string, times?: number): string { return who + "x" + (times ?? 1); } }
class Cat { name: string = "Michi"; owner: string = "Leo"; sound(): string { return "miau"; } call(who: string, times?: number): string { return "no"; } }
class Bird implements Animal { name: string = "Pío"; sound(): string { return "pío"; } }
class Box implements Named, Sized { name: string; size: number; extra: boolean = true; constructor(name: string, size: number) { this.name = name; this.size = size; } }
function greet(a: Animal): string { return a.name + ": " + a.sound(); }
function label(n: Named): string { return n.name; }
const animals: Animal[] = [new Dog(), new Cat(), new Bird()];
for (let i = 0; i < animals.length; i++) { const a = animals[i]; console.log(greet(a), a.legs === undefined ? "?" : a.legs); }
function pick(n: number): Animal { if (n == 0) return new Dog(); return new Cat(); }
console.log(greet(pick(0)), greet(pick(1)));
function ring(p: Pet<string>): string { return p.owner + p.call("a", 2) + p.call("b") + p.sound(); }
console.log(ring(new Dog()), ring(new Cat()));
const both: Both = { name: "n", size: 3, extra: false }; console.log(both.size, both.extra, label(both));
const box: Both = new Box("caja", 9); console.log(box.name, box.size, box.extra);
interface Options { depth: number; tags: string[]; } interface More extends Omit<Options, "tags"> { title: string; } const m: More = { depth: 2, title: "t" }; console.log(m.depth, m.title);
interface Base { kind: string; at: number; } interface Text extends Base { kind: "text"; body: string; } interface Num extends Base { kind: "num"; value: number; }
function show(e: Text | Num): string { switch (e.kind) { case "text": return e.at + e.body; case "num": return e.at + ":" + e.value; } }
console.log(show({ kind: "text", at: 1, body: "b" }), show({ kind: "num", at: 2, value: 7 }));
interface Empty extends Base { } const e: Empty = { kind: "k", at: 0 }; const back: Base = e; console.log(back.kind, back.at);
// Miembros opcionales que una clase no tiene, o declara sin el ?.
interface Beast { name: string; legs?: number; extra?: string[]; sound(): string; }
class Hound { name: string = "Toby"; legs: number = 4; sound(): string { return "guau"; } }
class Viper { name: string = "Kaa"; sound(): string { return "sss"; } }
class Odd { name: string = "Raro"; legs: number | undefined = undefined; extra: string[] = ["a", "b"]; sound(): string { return "?"; } }
function count(a: Beast): number { return a.legs ?? 0; }
function text(a: Beast): string { const e = a.extra; if (a.legs !== undefined && a.legs > 3) return a.name + " corre"; return a.name + " " + (e === undefined ? "-" : e.join("+")) + a.sound(); }
const all: Beast[] = [new Hound(), new Viper(), new Odd()]; for (let i = 0; i < all.length; i++) { console.log(count(all[i]), text(all[i])); }
console.log(count(all[0]) + count(all[1]), count(new Hound()) == count(new Hound()));
interface Opts { depth: number; label?: string; } class Full { depth: number = 1; label: string = "x"; } class Few { depth: number = 2; }
function line(o: Opts): string { return o.depth + (o.label ?? "sin"); } console.log(line(new Full()), line(new Few()), line({ depth: 3 }));
