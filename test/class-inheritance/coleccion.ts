interface Comparable<T> { compareTo(o: T): number; }
abstract class Entity { constructor(public readonly id: number) {} abstract key(): string; equals(o: Entity): boolean { return this.key() === o.key(); } }
class User extends Entity implements Comparable<User> { tags: Set<string> = new Set<string>(); constructor(id: number, public name: string, public age?: number) { super(id); } key(): string { return "u" + this.id; } compareTo(o: User): number { return this.name < o.name ? -1 : this.name > o.name ? 1 : 0; } }
class Admin extends User { level: number = 9; key(): string { return "admin/" + super.key(); } }
class Store<T extends Entity> { protected rows: Map<string, T> = new Map<string, T>(); save(x: T): this { this.rows.set(x.key(), x); return this; } find(k: string): T | undefined { return this.rows.get(k); } all(): T[] { return [...this.rows.values()]; } }
class Users extends Store<User> { sorted(): User[] { return this.all().sort((a, b) => a.compareTo(b)); } save(x: User): this { x.tags.add("saved"); return super.save(x); } oldest(): number { return this.all().reduce((m, u) => Math.max(m, u.age ?? 0), 0); } }
const st = new Users(); st.save(new User(1, "zoe", 30)).save(new Admin(2, "ana")).save(new User(3, "bea", 41));
console.log(st.sorted().map((u) => u.name), st.oldest(), st.find("admin/u2")?.name, st.find("u2") === undefined); console.log(st.find("admin/u2"));
const ent: Entity[] = st.all(); console.log(ent[0].equals(new User(1, "otro")), ent[1].equals(ent[0]), ent.map((e) => e.key())); const generic: Store<User> = st; generic.save(new Admin(9, "yo", 99)); console.log(st.oldest(), st.all().length);
function maxOf<T extends Entity>(xs: T[]): T { let m = xs[0]; for (const x of xs) if (x.id > m.id) m = x; return m; } console.log(maxOf(st.all()).name, maxOf<Entity>(ent).key());
