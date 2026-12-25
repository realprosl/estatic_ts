// rc de arrays, Map y Set.
const m: rc<Map<string, number[]>> = new Map<string, number[]>(); function put(t: rc<Map<string, number[]>>, k: string): void { t.set(k, [1, 2]); }
put(m, "a"); put(m, "b"); console.log(m.size, m.has("a"), [...m.keys()].join()); for (const [k, v] of m) console.log(k, v.length); m.delete("a"); console.log(m.size, m.get("b")?.length ?? 0);
const s: rc<Set<number>> = new Set<number>([1, 2, 2]); const s2 = s; s2.add(9); console.log(s.size, s.has(9)); s.forEach((n: number) => { console.log(n); });
const l: rc<number[]> = [3, 1, 2]; const l2 = l; l2.sort((a: number, b: number) => a - b); l[0] = 10; l2.push(4); console.log(l.join(), l2.length, l === l2, l.map((n: number) => n * 2).join(), l.slice(1).length);
let total = 0; for (const n of l) total += n; for (let i = 0; i < l.length; i++) total += l[i]; console.log(total, l.length, l.at(-1) ?? 0, l.pop() ?? 0, l2.length);
const grid: rc<rc<number[]>[]> = [[1], [2]]; const row = grid[1]; row.push(7); console.log(grid[1].join(), grid.length); console.log(l);
function fill(out: rc<string[]>, n: number): void { for (let i = 0; i < n; i++) out.push("x" + i); } const out: rc<string[]> = []; fill(out, 3); console.log(out.join(), out.includes("x1"), out.indexOf("x2"));
const made: rc<number[]> = l.filter((n: number) => n > 1); made.push(0); console.log(made.length, l.length);
class Tree { kids: rc<rc<Tree>[]> = []; parent: rc<Tree> | undefined = undefined; constructor(readonly id: number) { } }
const root: rc<Tree> = new Tree(1); const kid: rc<Tree> = new Tree(2); root.kids.push(kid); root.kids[0].kids.push(new Tree(3)); console.log(kid.kids.length, kid.kids[0].id, root.kids[0] === kid);
const { x, y } = { x: 1, y: 2 }; const [a, b] = l; console.log(x, y, a, b);
let cur: rc<Tree> | undefined = root; let ids = ""; while (cur !== undefined) { ids += "" + cur.id; cur = cur.kids.length > 0 ? cur.kids[0] : undefined; } console.log(ids);

