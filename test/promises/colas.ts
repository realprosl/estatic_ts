// Colas, valores compuestos y callbacks que escriben fuera: igual que en Node.
class Queue {
  items: number[] = []; waiting: ((n: number) => void)[] = [];
  push(n: number): void { const next = this.waiting.shift(); if (next !== undefined) { next(n); } else { this.items.push(n); } }
  take(): Promise<number> { const first = this.items.shift(); if (first !== undefined) return Promise.resolve(first); return new Promise((resolve) => { this.waiting.push(resolve); }); }
}
async function producer(q: rc<Queue>): Promise<void> { for (const n of [1, 2, 3]) { await sleep(2); q.push(n * 10); } }
async function consumer(q: rc<Queue>): Promise<number> { let total = 0; for (let i = 0; i < 3; i++) { total += await q.take(); console.log("lleva", total); } return total; }
async function main(): Promise<void> {
  const q: rc<Queue> = new Queue(); const c = consumer(q); await producer(q); console.log(await c);
  let settled = false; let log: string[] = [];
  const text = await new Promise<string>((resolve) => { setTimeout(() => resolve("tras 3"), 1); });
  await new Promise<void>((resolve) => { settled = true; log.push("dentro"); resolve(); }); console.log(text, settled, log);
  const big = await new Promise<{ name: string; list: number[] }>((resolve) => setTimeout(() => resolve({ name: "x", list: [1, 2] }), 1)); console.log(big.name, big.list);
  const none = await new Promise<number | undefined>((resolve) => { resolve(undefined); }); console.log(none === undefined);
  for (const r of await Promise.all([1, 2, 3].map((n) => new Promise<number>((resolve) => { setTimeout(() => resolve(n * n), 4 - n); })))) console.log(r);
}
await main();
