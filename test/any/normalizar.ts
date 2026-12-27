type Json = any;
class Store<T = any> { private data = new Map<string, T>(); set(k: string, v: T) { this.data.set(k, v); return this; } get(k: string): T | undefined { return this.data.get(k); } }
const st = new Store(); st.set("a", 1).set("b", { c: 2 }); console.log(st.get("a"), st.get("b").c, st.get("z"));
const users: Json = JSON.parse('[{"name":"B","age":30},{"name":"A","age":25,"x":{"y":1}}]');
users.sort((a: any, b: any) => a.age - b.age); console.log(users.map((u: any) => u.name)); const byName = users.reduce((acc: any, u: any) => { acc[u.name] = u; return acc; }, {}); console.log(byName.A.x.y, byName);
interface U { name: string; age: number } const typed: U[] = users; typed[0].age++; console.log(users[0].age, typed.length, typed[0].name); const names = users.map((u: U) => u.name.toLowerCase()); console.log(names);
function normalize(res: any): { id: string; tags: string[] }[] { return (res?.items ?? []).map((i: any) => ({ id: String(i.id), tags: Array.isArray(i.tags) ? i.tags : i.tags ? [i.tags] : [] })); }
console.log(normalize({ items: [{ id: 1, tags: "a" }, { id: "2", tags: ["b", "c"] }, { id: 3 }] }), normalize(null));
const get = (obj: any, path: string, def?: any): any => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj) ?? def; console.log(get({ a: { b: [10, 20] } }, "a.b.1"), get({}, "x.y", "def"));
const debounce = (fn: any) => fn; console.log(debounce((x: any) => x)(1));
