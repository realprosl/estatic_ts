// null y undefined se distinguen donde Node los distingue.
const v: (string | null | undefined)[] = ["a", null, undefined]; console.log(v, v[1] === v[2], v[1] == v[2], v[1] === v[1], v.map((x) => typeof x), v.map((x) => String(x)), v.map((x) => x ?? "-"));
interface Dog { name: string } interface Casa { perro: Dog | null; dueno?: string | null } const c: Casa = { perro: null }; console.log(c.perro === null, c.dueno === null, c.dueno === undefined, c.perro?.name, c.perro?.name === undefined);
c.perro = { name: "Rex" }; if (c.perro !== null) console.log(c.perro.name); c.dueno = null; console.log(c.dueno === undefined, c.dueno === null, c.dueno == undefined);
function primero(xs: number[]): number | null { return xs.length > 0 ? xs[0] : null; } console.log(primero([]), primero([4]), (primero([]) ?? 1) + 1, primero([]) === undefined);
let actual: string | null = "x"; const borra = (): void => { actual = null; }; borra(); console.log(actual, actual === null); const m = new Map<string, number>(); console.log(m.get("z") === undefined, m.get("z") === null, m.get("z") == null);
const w = v.length > 5 ? null : 3; if (w !== null) console.log(w + 1); const q = c.perro === null ? null : c.perro.name; console.log(q); console.log(m.get("z") ?? null, primero([7]) ?? primero([]), primero([]) ?? m.get("q"));
const { perro } = c; console.log(perro === null ? "sin" : perro.name); console.log(v.filter((x) => x != null).length, v.filter((x) => x !== null).length, v.indexOf(null), v.includes(undefined), [null, 1, 2].length);
async function pide(n: number): Promise<string | null> { return n > 0 ? "ok" : null; } async function main(): Promise<void> { const r = await pide(0); console.log(r, r === null, await pide(1)); } main();
