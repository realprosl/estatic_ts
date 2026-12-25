// Listas enlazadas, async y rc dentro de colecciones.
interface Node1 { v: number; next?: rc<Node1>; } class End { v: number = 9; next: rc<Node1> | undefined = undefined; last: boolean = true; }
let head: rc<Node1> = { v: 0 }; for (let i = 1; i < 5; i++) { const n: rc<Node1> = { v: i, next: head }; head = n; }
const end: rc<End> = new End(); let c: rc<Node1> | undefined = head; let s = 0; while (c !== undefined) { s += c.v; if (c.next === undefined && c !== end) { c.next = end; } c = c.next; } console.log(s, end.v);
end.next = undefined; c = head; let k = 0; while (c !== undefined && k < 20) { k++; c = c.next; } console.log(k);
async function later(p: rc<Node1>): Promise<number> { await sleep(1); p.v = 77; return p.v; } console.log(await later(end), end.v);
function each(l: rc<rc<Node1>[]>, f: (n: rc<Node1>) => void): void { for (const n of l) f(n); } const list: rc<rc<Node1>[]> = [head, end]; each(list, (n: rc<Node1>) => { n.v += 1; }); console.log(head.v, end.v); const [first] = list; console.log(first === head);
const nested = new Map<string, rc<rc<Node1>[]>>(); nested.set("a", list); nested.get("a")?.push(end); console.log(list.length); const g = nested.get("a"); if (g !== undefined) { g[0].v = 1; g.push(head); } console.log(head.v, list.length);
class Reg { items: rc<Map<string, rc<Node1>>> = new Map<string, rc<Node1>>(); add(k: string, n: rc<Node1>): void { this.items.set(k, n); } get(k: string): rc<Node1> | undefined { return this.items.get(k); } }
const reg = new Reg(); reg.add("e", end); const got = reg.get("e"); if (got) got.v = 5; console.log(end.v, reg.get("zz") === undefined, reg.get("e") === end); const copy = reg; copy.add("h", head); console.log(reg.items.size);
