// async: el error llega a quien espera. sleep(ms) lo pone la prueba cuando lo ejecuta Node.
async function fail(ms: number, m: string): Promise<number> { await sleep(ms); throw new Error(m); }
async function ok(ms: number, n: number): Promise<number> { await sleep(ms); return n; }
async function now(): Promise<string> { throw new TypeError("ya"); }
async function use(): Promise<string> {
  try { const a = await ok(5, 3); console.log("a", a); const b = await fail(5, "tarde"); console.log("no", b); }
  catch (e) { console.log("catch", e.message); await sleep(1); console.log("tras await en catch"); }
  finally { await sleep(1); console.log("finally async"); }
  try { return await now(); } catch (e) { return "r:" + e.name; }
}
console.log(await use());
try { console.log(await Promise.all([ok(1, 1), fail(2, "todas"), ok(3, 3)])); } catch (e) { console.log("all", e.message); }
console.log(await Promise.all([ok(3, 1), ok(1, 2)]));
try { console.log(await Promise.race([fail(1, "carrera"), ok(20, 2)])); } catch (e) { console.log("race", e.message); }
const s = await Promise.allSettled([ok(1, 1), fail(1, "s")]);
for (const x of s) { console.log(1); }
async function loop(): Promise<number> {
  let n = 0;
  while (true) { try { n++; if (n < 3) await fail(1, "intento " + n); return n; } catch (e) { console.log(e.message); continue; } finally { console.log("f", n); } }
}
console.log(await loop());
async function* gen(): AsyncGenerator<number> { yield 1; await sleep(1); yield 2; throw new Error("gen async"); }
try { for await (const v of gen()) console.log(v); } catch (e) { console.log(e.message); }
function* sync(): Generator<number> { try { yield 1; yield 2; } finally { console.log("fin gen"); } throw new RangeError("gen"); }
try { for (const v of sync()) console.log(v); } catch (e) { console.log(e.name, e.message); }
try { console.log(await Promise.any([fail(1, "p1"), ok(5, 9)])); } catch (e) { console.log("no"); }
async function nested(): Promise<number> { try { return await ok(1, 4); } finally { try { await fail(1, "en finally"); } catch (e) { console.log(e.message); } } }
console.log(await nested());
class Service { calls: number = 0; async get(n: number): Promise<string> { this.calls++; if (n < 0) throw new RangeError("negativo"); await sleep(1); return "v" + n; } }
const service = new Service();
for (const n of [1, -1, 2]) { try { console.log(await service.get(n)); } catch (e) { console.log(e.name); } }
console.log(service.calls);
