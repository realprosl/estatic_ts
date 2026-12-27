class Lista { xs: number[] = [3, 1, 2]; *items(): Generator<number> { for (const x of this.xs) yield x; } }
const l = new Lista();
const ys = [...l.items(), 9]; const zs = ys; zs.push(7);
console.log(ys, Math.max(...ys), Math.min(4, ...l.xs), Math.max(...l.items()));
const s = new Set<string>(["a", "b"]); console.log([...s], [..."hola"].length, [...s, "c"].join("-"));
const m = new Map<string, Lista>([["l", l]]); for (const [k, v] of [...m]) { v.xs.push(10); console.log(k, l.xs.length); }
const objs = [...[l]]; objs[0].xs.push(11); console.log(l.xs);
