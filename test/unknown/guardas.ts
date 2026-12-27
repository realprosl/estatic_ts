type User = { id: number; name: string; email?: string };
function isUser(x: unknown): x is User {
  return typeof x === "object" && x !== null && "id" in x && typeof (x as any).id === "number" && "name" in x && typeof (x as any).name === "string";
}
function assertString(x: unknown, label: string): asserts x is string { if (typeof x !== "string") throw new TypeError(label + " no es string"); }
function describe(x: unknown): string {
  if (x === null) return "null";
  if (Array.isArray(x)) return "array(" + x.length + ")";
  switch (typeof x) { case "string": return "s:" + x.toUpperCase(); case "number": return "n:" + x.toFixed(2); case "boolean": return x ? "si" : "no"; case "undefined": return "undef"; case "function": return "fn"; default: return "obj"; }
}
const values: unknown[] = ["a", 1, true, null, undefined, [1, 2], { a: 1 }, () => 1];
for (const v of values) console.log(describe(v));
const raw: unknown = JSON.parse('{"id":7,"name":"Ana"}');
if (isUser(raw)) console.log(raw.id + 1, raw.name, raw.email); else console.log("no");
console.log(isUser({ id: "x" }), isUser(null), isUser(3));
try { assertString(5, "campo"); } catch (e: unknown) { console.log(e instanceof Error ? e.message : String(e)); }
const s: unknown = "hola"; assertString(s, "s"); console.log(s.length);
class Dog { constructor(public name: string) {} bark() { return this.name + "!"; } }
const d: unknown = new Dog("Rex"); if (d instanceof Dog) console.log(d.bark()); console.log(d);
const rec = { a: 1, b: "x" } as Record<string, unknown>;
for (const k of Object.keys(rec)) console.log(k, rec[k]); console.log(typeof rec.a, String(rec.b), JSON.stringify(rec));
const m = new Map<string, unknown>(); m.set("k", 1); m.set("z", [1]); console.log(m, m.get("k") === 1, m.size);
