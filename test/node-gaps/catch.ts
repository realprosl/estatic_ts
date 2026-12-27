async function bad(m: string): Promise<number> { await new Promise<void>((r) => setTimeout(r, 1)); throw new Error(m); }
async function good(): Promise<number> { return 7; }
console.log(await good().catch(() => 0), await bad("a").catch((e) => { console.log("c", e.message); return -1; }), await bad("b").catch(() => undefined));
await bad("c").then((v) => { console.log("no", v); }).catch((e: Error) => { console.log("tras then", e.message); }).finally(() => { console.log("fin"); });
try { await bad("d").finally(() => { console.log("limpio"); }); } catch (e) { console.log("sigue", (e as Error).message); }
good().then((v) => { if (v > 5) throw new Error("en then"); return v; }).catch((e) => { console.log(e.message); return 1; }).then((v) => { console.log("v", v); });
await bad("e").catch(async (e) => { await good(); console.log("async", e.message); return 5; }).then((v) => { console.log(v); }); async function outer(): Promise<number> { return bad("f"); } await outer().catch((e) => { console.log(e.message); });
const f = async (x: number) => { if (x > 1) throw new Error("grande"); }; await f(1); await f(2).catch((e) => { console.log(e.message); });
