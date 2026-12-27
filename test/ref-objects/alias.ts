class Dog { name: string; age: number = 1; constructor(name: string) { this.name = name; } birthday(): void { this.age++; } }
function rename(d: Dog, to: string): void { d.name = to; }
const a = new Dog("Toby"); const b = a; b.age = 5; rename(b, "Rex"); a.birthday();
console.log(a.name, a.age, b.name, b.age, a === b);
const list: Dog[] = [a, b, new Dog("Luna")]; list[0].age = 40;
console.log(b.age, list[1].age, list.length, list.indexOf(b), list.includes(list[2]));
const l2 = list; l2.push(new Dog("Kira")); console.log(list.length, l2 === list);
interface NA { name: string; age: number; } const c: NA = { ...a }; c.name = "copia"; console.log(a.name, c.name);
const l3 = [...list]; l3.pop(); l3[0].name = "Zeus"; console.log(list.length, l3.length, a.name);
for (const d of list) d.age += 100;
console.log(list.map((d: Dog): number => d.age).join(","));
let p: Dog = list[2]; p = list[3]; p.name = "otra"; console.log(list[2].name, list[3].name);
const f = list.filter((d: Dog): boolean => d.age > 101); f[0].name = "filtrada"; console.log(a.name, list[0].name);
const o = list.find((d: Dog): boolean => d.name === "Luna"); if (o !== undefined) { o.age = -1; } console.log(list[2].age);
