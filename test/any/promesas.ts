async function f(x: any): Promise<any> { if (x < 0) throw new Error("neg " + x); return { v: x }; }
async function main() {
  const xs: any = [1, 2]; const rs = await Promise.all(xs.map(async (x: any) => (await f(x)).v * 2)); console.log(rs);
  try { await f(-1); } catch (e: any) { console.log(e.message); }
  const p: any = f(3); p.then((r: any) => console.log("then", r)).catch((e: any) => console.log(e)); console.log((await p).v, (await p).v);
  const bad: any = f(-2); await bad.catch((e: any) => console.log("catch", e.message)).finally(() => console.log("fin"));
  const st: any = await Promise.allSettled([f(1), f(-5)] as any); console.log(st[0].status, st[1].reason.message);
  const n: Promise<{ v: number }> = p; console.log((await n).v); const r: any = await Promise.race([f(7)] as any); console.log(r);
  const retry = async (fn: () => Promise<any>, times: number): Promise<any> => { let last: any; for (let i = 0; i < times; i++) { try { return await fn(); } catch (e) { last = e; } } throw last; }; let k = 0; console.log(await retry(async () => { k++; if (k < 3) throw new Error("x"); return k; }, 5));
  try { await retry(() => f(-9), 2); } catch (e) { console.log((e as Error).message); }
}
main();
