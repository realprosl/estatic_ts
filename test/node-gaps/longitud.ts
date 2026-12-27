const q = [1, 2]; let n = 0; while (q.length) { q.shift(); n++; }
if (!q.length) console.log("vacía", n); if (q.length || n) console.log("o"); console.log(q.length ? 1 : 2, q.length && 3);
const s = "abc"; if (s.length && n) console.log(s.length); const m = new Map<string, number>(); if (!m.size) console.log(m.size);
interface P { tags: string[]; length: number } const p: P = { tags: ["a"], length: 0 }; if (p.tags.length && !p.length) console.log("p");
