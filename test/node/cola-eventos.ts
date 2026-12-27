import { setTimeout as sleep } from "node:timers/promises";
import { EventEmitter } from "node:events";
type Job<T> = () => Promise<T>;
class Queue extends EventEmitter {
  private running = 0;
  private pending: (() => void)[] = [];
  constructor(private readonly concurrency: number) { super(); }
  push<T>(job: Job<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        this.running++;
        job().then(resolve, reject).finally(() => {
          this.running--;
          const next = this.pending.shift();
          if (next) next(); else if (this.running === 0) this.emit("idle");
        });
      };
      if (this.running < this.concurrency) run(); else this.pending.push(run);
    });
  }
}
async function retry<T>(fn: () => Promise<T>, times: number, delay = 1): Promise<T> {
  let last: Error | undefined;
  for (let i = 0; i < times; i++) {
    try { return await fn(); } catch (e) { last = e as Error; await sleep(delay * 2 ** i); }
  }
  throw last ?? new Error("sin intentos");
}
async function main(): Promise<void> {
  const q = new Queue(2);
  q.on("idle", () => console.log("cola vacía"));
  const order: string[] = [];
  const job = (name: string, ms: number): Job<string> => async () => { order.push(`+${name}`); await sleep(ms); order.push(`-${name}`); return name; };
  const res = await Promise.all([q.push(job("a", 60)), q.push(job("b", 20)), q.push(job("c", 90))]);
  console.log(res, order.join(" "));
  let n = 0;
  console.log(await retry(async () => { if (++n < 3) throw new Error("aún no"); return n; }, 5));
  const settled = await Promise.allSettled([Promise.resolve(1), Promise.reject(new Error("mal")), retry<number>(() => Promise.reject(new Error("nunca")), 2)]);
  for (const s of settled) console.log(s.status === "fulfilled" ? s.value : (s.reason as Error).message);
  const winner = await Promise.race([sleep(50).then(() => "lento"), sleep(5).then(() => "rápido")]);
  console.log(winner);
}
main();
