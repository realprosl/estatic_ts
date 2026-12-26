const textos = ["", "abc", " 12 ", "0x10", "0b101", "0o17", "0x", "0xg", "1e3", "1e", ".5", "5.", ".", "-3.25", "+7", "--1", "-0", "Infinity", "-Infinity", "infinity", "1_000", "12px", "\t\n8\r", "0x1fffffffffffff", "9007199254740993", "1e400", "-0x10", "\u00a05\u3000", "0b", "0b2", "0o8", "0X1F"];
for (const t of textos) console.log(JSON.stringify(t), Number(t));
console.log(1 / Number("-0"), 1 / Number(" -0 "), Number(true), Number(false), Number(3.5), Number(undefined));
console.log(textos.slice(0, 4).map(Number), [1, 2.5, -0].map(String), [true, false].map(String), [0, 1, NaN2(), -1].map(Boolean));
function NaN2(): number { return Number("x"); }
let n: number | undefined = 4; let s: string | undefined = "5"; let b: boolean | undefined = true;
console.log(Number(n), Number(s), Number(b), String(n), String(s), String(b), Boolean(n), Boolean(s), Boolean(b));
if (textos.length > 3) { n = undefined; s = undefined; b = undefined; }
console.log(Number(n), Number(s), Number(b), String(n), String(s), String(b), Boolean(n), Boolean(s), Boolean(b));
const u: (string | number)[] = ["7", 8, "x"]; for (const v of u) console.log(Number(v), String(v), Boolean(v));
console.log(u.map(Number), u.map(String));
enum Color { Rojo = 3, Verde } enum Nombre { A = "a1", B = "22" }
console.log(Number(Color.Verde), String(Color.Rojo), String(Nombre.A), Number(Nombre.B), Boolean(Color.Rojo));
console.log(String(undefined), Boolean(undefined), Boolean(""), Boolean("0"), Boolean(0), Boolean([1]), Boolean({ a: 1 }));
const palabras = ["a", "", "b", ""]; console.log(palabras.filter(Boolean), ["1", "0", "x"].filter(Number), palabras.some(Boolean), palabras.every(Boolean), palabras.findIndex(Boolean));
console.log(Array.from(["1", "2"], Number), "3,4".split(",").map(Number).reduce((a, x) => a + x, 0));
console.log(Number("12") + 1, Number("3") * 2, `${Number("4")}`, Number.isInteger(Number("4")), Number.MAX_SAFE_INTEGER, Number.isNaN(Number("z")));
const r: Record<string, string> = { edad: "30" }; console.log(Number(r["edad"]), Number(r["nada"]));
console.log(String(1e21), String(-0), String(0.1 + 0.2), Number(String(0.1)));
class C { valor = "6"; n(): number { return Number(this.valor); } } console.log(new C().n(), Number(new C().valor));
const cond = Boolean(n) ? "si" : "no"; if (Boolean("x") && !Boolean("")) console.log(cond);
