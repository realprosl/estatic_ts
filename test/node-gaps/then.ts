async function p(n: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, n)); return n; }
async function now(s: string): Promise<string> { return s; }
now("a").then((v) => { console.log("then", v); }); console.log("síncrono"); Promise.resolve(3).then((v) => v * 2).then((v) => p(v)).then((v) => { console.log("encadenado", v); }).finally(() => { console.log("fin"); });
const t = p(20).then((v) => `v${v}`); console.log(await t); now("x").then(() => { console.log("sin parámetro"); });
class Box { items: number[] = []; } const all = await Promise.all([p(1), p(2)]).then((l) => l.length); console.log(all);
async function vv(): Promise<void> {} vv().then(() => { console.log("void"); }); const r = await now("q").then((s) => ({ s, n: 1 })); console.log(r); const u = now("z"); u.then((z) => { console.log(z); }); await p(5);
let count = 0; for (const n of [3, 1, 2]) p(n * 10).then((v) => { count += v; console.log(v, count); }); await p(50); console.log(count);
