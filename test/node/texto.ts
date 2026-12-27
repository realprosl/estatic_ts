const text = `uno dos tres dos
cuatro   cinco`;
const words = text.split(/\s+/).filter(Boolean); const freq = new Map<string, number>(); for (const w of words) freq.set(w, (freq.get(w) ?? 0) + 1);
const top = [...freq.entries()].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, 2); console.log(top, words.length);
console.log(text.replace(/(\w+) (\w+)/, "$2 $1").split("\n")[0], "a-b_c".split(/[-_]/), "camelCaseTexto".replace(/([A-Z])/g, (m) => "_" + m.toLowerCase()));
console.log("abc".padStart(5, "*"), "x".repeat(3), " t ".trim(), "a,b,,c".split(",").map((s) => s || "-").join("|"), "Ñandú".normalize("NFD").length > 5, [..."héllo"].reverse().join(""));
console.log([1, 2, 3, 4].reduce<Record<string, number[]>>((acc, n) => { const k = n % 2 ? "impar" : "par"; (acc[k] ||= []).push(n); return acc; }, {}));
console.log(new Date(0).toISOString(), typeof Date.now(), (1234.5678).toFixed(2), (0.1 + 0.2).toPrecision(3), parseInt("42px", 10), Number("0x1f"), 7 % -3, -7 >> 1, 5 / 2 | 0);
