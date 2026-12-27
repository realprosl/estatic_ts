const partes = [{ t: "a", v: 1 }, { t: "b", v: 2 }];
const saca = (s: string): { x: string; n: number } => { return { x: s, n: s.length }; }; console.log(saca("hola"));
for (let i = 0, j = 5; i < j; i++, j--) console.log(i, j);
interface Cab { "con-guion"?: string; normal: number } const cab: Cab = { "con-guion": "g", normal: 1 }; console.log(cab, cab["con-guion"]);
const { a, b } =
  { a: 1, b: "z" };
console.log(a, b, `${"a/b".replace(/\//g, "~1")}!`, partes.map(({ v }) => v));
const ks = { uno: { n: 1 }, dos: { n: 2 } } as const satisfies Record<string, { n: number }>; console.log(ks.uno.n);
