// El callback cambia la colección que se recorre, por otra referencia.
class P { constructor(readonly m: rc<Map<string, number>>, readonly l: rc<string[]>) { } }
const m: rc<Map<string, number>> = new Map<string, number>(); const l: rc<string[]> = []; const p = new P(m, l);
for (let i = 0; i < 80; i++) { m.set("clave larga de verdad " + i, i); l.push("valor largo de verdad " + i); }
let k = 0; m.forEach((v: number, key: string) => { k += v; if (v < 70) p.m.delete(key); if (v < 3) p.m.set("nueva clave bien larga " + v, 1000 + v); let live = 0; if (v == 60) { for (const [a, b] of p.m) live += b; } k += live; }); console.log(k, m.size, [...m.keys()].length);
let s = 0; l.forEach((x: string, i: number) => { s += x.length; if (i < 100) p.l.push("otro valor largo de verdad " + i); }); console.log(s, l.length);

const srt: rc<number[]> = [3, 1, 2]; const al = srt; srt.sort((a: number, b: number) => a - b); console.log(al.join()); console.log(l.find((x: string) => { p.l.push("z"); return x.endsWith("9"); }) ?? "-", l.reduce((a: number, x: string) => a + x.length, 0));
