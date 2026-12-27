// validador y normalizador
type Rule = { type: string; required?: boolean; items?: any; min?: number };
const schema: Record<string, Rule> = { name: { type: "string", required: true }, age: { type: "number", min: 18 }, tags: { type: "array", items: "string" } };
function validate(data: any, rules: Record<string, Rule>): string[] {
  const errors: string[] = [];
  for (const [key, rule] of Object.entries(rules)) {
    const value = data[key];
    if (value === undefined || value === null) { if (rule.required) errors.push(`${key}: required`); continue; }
    if (rule.type === "array") { if (!Array.isArray(value)) errors.push(`${key}: not array`); else value.forEach((v: any, i: number) => { if (typeof v !== rule.items) errors.push(`${key}[${i}]: ${typeof v}`); }); continue; }
    if (typeof value !== rule.type) errors.push(`${key}: expected ${rule.type}, got ${typeof value}`);
    else if (rule.min !== undefined && value < rule.min) errors.push(`${key}: ${value} < ${rule.min}`);
  }
  return errors;
}
console.log(validate({ name: "a", age: 20, tags: ["x"] }, schema)); console.log(validate({ age: 3, tags: ["x", 1] }, schema)); console.log(validate({ name: 3, tags: {} }, schema));
const q: any = { page: "2", filter: { a: 1, b: undefined } }; const { page = "1", limit = 10, filter } = q; console.log(Number(page) * limit, filter, Object.keys(filter));
function flatten(o: any, prefix = ""): Record<string, unknown> { let out: Record<string, unknown> = {}; for (const k of Object.keys(o)) { const v = o[k]; const p = prefix ? prefix + "." + k : k; if (v && typeof v === "object") out = { ...out, ...flatten(v, p) }; else out[p] = v; } return out; }
console.log(flatten({ a: { b: { c: 1 }, d: [1, 2] }, e: "x" }));
