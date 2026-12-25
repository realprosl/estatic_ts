// Con async, temporizadores y promesas.
async function wait(): Promise<() => number> { let n = 0; await sleep(1); n = 5; const f = () => { n++; return n; }; await sleep(1); n += 10; return f; } const w = await wait(); console.log(w(), w());
function later(): void { let ticks = 0; const tick = () => { ticks++; console.log("tick", ticks); if (ticks < 3) setTimeout(tick2, 1); }; const tick2 = () => { ticks += 1; console.log("t2", ticks); }; setTimeout(tick, 1); } later(); await sleep(30);
function debounce(): (s: string) => void { let last = ""; let count = 0; return (s: string) => { last = s; count++; setTimeout(() => { if (count > 0) { console.log("fin", last, count); count = 0; } }, 5); }; } const db = debounce(); db("a"); db("b"); await sleep(30);
const asyncs = (() => { let n = 0; return async (k: number): Promise<number> => { n += k; await sleep(1); n += k; return n; }; })(); console.log(await asyncs(1), await asyncs(2));
function make(): Promise<number> { let sum = 0; return new Promise<number>((done) => { const step = () => { sum += 7; done(sum); }; setTimeout(step, 1); }); } console.log(await make());
