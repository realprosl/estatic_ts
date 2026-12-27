class T { private c = 2; get f(): number { return this.c * 2; } set f(v: number) { this.c = v; } save() { return this.c; } }
const t: any = new T(); console.log(t.f); t.f = 5; console.log(t.f, t.save(), "f" in t); t.f--; console.log(t.f); do { t.f = t.f / 4; } while (t.f > 3); console.log(t.f);
