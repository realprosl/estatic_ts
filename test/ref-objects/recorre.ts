class E { v: number; vivo: boolean = true; constructor(v: number) { this.v = v; } }
const xs = [new E(1), new E(2), new E(3)]; for (const e of xs) { if (e.v === 1) xs.push(new E(10)); if (e.v < 3) e.vivo = false; } console.log(xs.length, xs.filter((e: E): boolean => e.vivo).length);
for (let i = xs.length - 1; i >= 0; i--) if (!xs[i].vivo) xs.splice(i, 1); console.log(xs.length);
const m = new Map<number, E>(); m.set(1, xs[0]); m.set(2, xs[1]); for (const [k, e] of m) { if (k === 1) m.delete(2); e.v *= 2; } console.log(m.size, xs[0].v);
xs.forEach((e: E, i: number): void => { if (i === 0) xs.pop(); }); console.log(xs.length); class H { l: E[] = []; vacia(): void { this.l.forEach((e: E): void => { this.l = []; e.v = 0; }); } } const h = new H(); h.l = xs; h.l.push(new E(4)); h.vacia(); console.log(h.l.length, xs.length, xs[0].v);
