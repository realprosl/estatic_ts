type Job<T> = () => Promise<T>;
class Queue {
  private running = 0; private waiting: (() => void)[] = []; done = 0;
  constructor(private readonly limit: number) {}
  async run<T>(job: Job<T>): Promise<T> {
    if (this.running >= this.limit) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.running++;
    try { return await job(); } finally { this.running--; this.done++; this.waiting.shift()?.(); }
  }
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const q = new Queue(2); const log: string[] = [];
const results = await Promise.allSettled([1, 2, 3, 4].map((n) => q.run(async () => { log.push(`in${n}`); await sleep(5 * n); if (n === 3) throw new Error("tres"); return n * n; })));
for (const r of results) console.log(r.status === "fulfilled" ? r.value : r.reason.message);
console.log(log.join(" "), q.done);
