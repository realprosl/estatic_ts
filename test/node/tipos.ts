type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value }); const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
function div(a: number, b: number): Result<number, string> { return b === 0 ? err("div0") : ok(a / b); }
for (const r of [div(6, 3), div(1, 0)]) { if (r.ok) console.log(r.value); else console.log(r.error); }
const COLORS = ["red", "green"] as const; type Color = (typeof COLORS)[number]; const isColor = (s: string): s is Color => (COLORS as readonly string[]).includes(s); console.log(isColor("red"), isColor("x"));
const conf = { port: 80, host: "h" } satisfies Record<string, string | number>; console.log(conf.port + 1, Object.entries(conf).length);
function assertNever(x: never): never { throw new Error("nunca " + x); } type Sh = { k: "c"; r: number } | { k: "s"; l: number }; const area = (s: Sh) => { switch (s.k) { case "c": return s.r * 3; case "s": return s.l ** 2; default: return assertNever(s); } }; console.log(area({ k: "s", l: 3 }));
