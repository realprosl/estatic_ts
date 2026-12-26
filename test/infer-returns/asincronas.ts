function espera(ms: number) { return new Promise<void>((resolve) => { setTimeout(resolve, ms); }); }
async function lee(n: number) { await espera(1); if (n < 0) return undefined; return { n, doble: n * 2 }; }
async function nada() { await espera(1); }
class Api { base = 10; async pide(n: number) { await espera(1); return this.base + n; } }
async function todo() { const a = await lee(2); await nada(); const b = await new Api().pide(5); const xs = await Promise.all([1, 2].map(async (x) => x * b)); return [a?.doble ?? 0, b, ...xs]; }
async function baja(n: number) { if (n == 0) return "fin"; await espera(1); return await baja(n - 1); }
function* cuenta(n: number) { for (let i = 0; i < n; i++) yield i; }
function* pares(n: number) { for (const x of cuenta(n)) if (x % 2 == 0) yield x; yield* [100, 102]; }


async function* goteo(n: number) { for (let i = 0; i < n; i++) { await espera(1); yield "g" + i; } }
async function main() {
  console.log((await todo()).join(","), await baja(3), (await lee(-1)) == undefined);
  let s = ""; for (const x of pares(5)) s = s + x + ","; console.log(s);
  for await (const g of goteo(2)) console.log(g);
}
main();
function* mixto(n: number) { yield n; if (n > 1) yield "dos"; yield undefined; }
function* filas(n: number) { yield []; yield [n]; }
for (const x of mixto(2)) console.log(x == undefined ? "nada" : typeof x);
for (const f of filas(7)) console.log(f.length);
