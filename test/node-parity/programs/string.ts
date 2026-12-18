const s: string = "  Hola, Mundo  ";
const t: string = s.trim();
console.log(t, t.length);
console.log(s.trimStart() + "|" + s.trimEnd() + "|");
console.log(t.toUpperCase(), t.toLowerCase());
console.log(t.indexOf("o"), t.lastIndexOf("o"), t.indexOf("zz"));
console.log(t.includes("Mun"), t.startsWith("Hola"), t.endsWith("x"));
console.log(t.slice(0, 4), t.slice(-5), t.slice(2, -2), t.substring(6, 11), t.substring(11, 6));
console.log(t.split(", ").join("/"), "a,b,,c".split(",").length, "abc".split("").join("-"));
console.log("ab".repeat(3), "5".padStart(3, "0"), "5".padEnd(3, "."));
console.log("a-b-a".replace("a", "x"), "a-b-a".replaceAll("a", "x"));
console.log("abc".charAt(1), "abc".charCodeAt(1), "abc".at(-1) ?? "nada", "abc".at(9) ?? "nada");
console.log("b" > "a", "B" < "a", "abc" == "abc");
for (const c of "xyz") { console.log(c); }
console.log(`${1 + 1} ${true} ${"x"} ${1.5}`);
console.log("a\tb\\n\"q\"");
