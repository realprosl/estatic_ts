// solo con --unknown
function parse(v: unknown): number { if (typeof v === "number") return v; if (typeof v === "string") return Number(v); if (typeof v === "object" && v !== null) return Object.keys(v).length; return -1; }
console.log(parse(3), parse("4"), parse({ a: 1, b: 2 }), parse(null), parse(undefined), parse(true));
type Schema = { name: string; check: (v: unknown) => boolean }; const isStr = (v: unknown): v is string => typeof v === "string";
const schema: Schema[] = [{ name: "a", check: v => typeof v === "string" && v.length > 1 }, { name: "b", check: isStr }];
const input: Record<string, unknown> = { a: "xx", b: 3 }; for (const s of schema) console.log(s.name, s.check(input[s.name]));
const u: unknown = [1, "a", null]; if (Array.isArray(u)) { for (const x of u) console.log(typeof x, x); console.log(u.length, u.filter(x => typeof x === "string").length, u.every(x => x !== undefined)); }
const r = u as unknown[]; console.log(r.length); let z: unknown = 1; z = "b"; console.log(z === "b", z, `${String(z)}`);
if (z === "b") console.log(z.length); const n = (z as string).length; console.log(n);
function safe(x: unknown): string { try { return JSON.stringify(x) } catch { return "?" } } console.log(safe({ a: [1, { b: null }] }), safe("x"), safe(3));
