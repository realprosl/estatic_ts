const t = "el perro  y\tel gato";
console.log(t.split(/\s+/), t.replace(/el/g, "un"), t.replace(/e(l)/, "[$1$&$$$2$0]"), /gato$/.test(t), t.match(/g(a)t(o)/)?.length);
console.log("a1b22c".split(/(\d+)/), "a,b;c".split(/[,;]/), "abc".split(/(?:)/), "2024-01-02".match(/(\d+)-(\d+)/)?.length);
const re = new RegExp("(\\d+)", "g"); console.log(re.test("a1"), re.lastIndex, re.source, re.flags); let m = re.exec("a1b22"); while (m) { console.log(m[0]); m = re.exec("a1b22"); }
console.log("nada".match(/x/), /x/.exec("nada"), "nada".match(/x/) === undefined);
console.log("juan perez".replace(/\b\w/g, (c) => c.toUpperCase()), "a-b-c".replace(/-(\w)/g, (todo, letra) => letra.toUpperCase()), "x1y2".replace(/(\w)(\d)/g, (todo, a, b, pos, entero) => b + a + pos + entero.length));
console.log("a.b.c".replaceAll(/\./g, "/"), "x".replace(/y/, "z"), "aXbX".search(/X/), "a1b2".match(/\d/g), [..."a1b2".matchAll(/([a-z])(\d)/g)].map((x) => x[2] + x[1]));
function limpia(r: RegExp, s: string): string { return s.replace(r, ""); } console.log(limpia(/[aeiou]/gi, "MurciElago"));
const partes = `${"a b".split(/ /).length}`; console.log(partes, "x y".split(/ /).map((p) => p + "!"));
if (/^\d+$/.test("123") && !/^\d+$/.test("12a")) console.log("num"); const email = /^[^@\s]+@[^@\s]+\.\w+$/; console.log(email.test("a@b.co"), email.test("a b@c"));
