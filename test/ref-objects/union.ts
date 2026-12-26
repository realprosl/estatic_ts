interface Circ { kind: "circ"; r: number; } interface Rect { kind: "rect"; w: number; h: number; } type Fig = Circ | Rect;
function escala(f: Fig, k: number): void { if (f.kind === "circ") { f.r *= k; } else { f.w *= k; f.h *= k; } }
function area(f: Fig): number { switch (f.kind) { case "circ": return 3 * f.r * f.r; case "rect": return f.w * f.h; } }
const a: Fig = { kind: "circ", r: 2 }; const figs: Fig[] = [a, { kind: "rect", w: 2, h: 3 }]; for (const f of figs) escala(f, 2); console.log(figs.map(area).join(" ")); if (a.kind === "circ") console.log(a.r); console.log(figs[0] === a);
