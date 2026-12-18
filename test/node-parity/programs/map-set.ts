const m: Map<string, number> = new Map<string, number>();
m.set("uno", 1).set("dos", 2); m.set("uno", 11);
console.log(m.size, m.get("uno") ?? -1, m.get("x") ?? -1, m.has("dos"));
for (const [k, v] of m) { console.log(k, v); }
for (const k of m.keys()) { console.log(k); }
for (const v of m.values()) { console.log(v); }
m.forEach((v: number, k: string): void => { console.log(k + "=" + v); });
console.log(m.delete("uno"), m.delete("uno"), m.size); m.set("uno", 5);
console.log([...m.keys()].join(",")); console.log(m); m.clear(); console.log(m.size);
const s: Set<number> = new Set<number>([3, 1, 3, 2]);
console.log(s.size, s.has(1), s.has(9)); s.add(1).add(8); s.delete(3);
console.log(s);
for (const n of s) { console.log(n); }
