async function f(n: number): Promise<number> { return n; }
const fin = Date.now(); setTimeout(() => { console.log("timer"); }, 1); while (Date.now() < fin + 5) { }
console.log(await f(1)); console.log((await Promise.all([f(2), f(3)])).join(",")); console.log(await f(4).then((x) => x + 1)); for (let k = 0; k < 3; k++) console.log("k", await f(k));
await new Promise<void>((done) => setTimeout(done, 3)); console.log("fin");
