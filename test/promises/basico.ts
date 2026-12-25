// new Promise sin excepciones: igual que en Node (compiler/driver/promises.test.ts).
const wait = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });
function delayed(ms: number, value: string): Promise<string> { return new Promise((resolve) => { setTimeout(() => resolve(value), ms); }); }
async function first(): Promise<void> {
  const p = new Promise<number>((resolve) => { console.log("ejecutor"); resolve(1); resolve(2); console.log("sigue"); });
  console.log("después", await p);
}
await first();
await wait(2); await new Promise((resolve) => setTimeout(resolve, 2));
console.log(await delayed(3, "a"), await Promise.all([delayed(4, "x"), delayed(1, "y")]), await Promise.race([delayed(9, "lento"), delayed(1, "rápido")]));
let calls = 0; let count = 0;
await new Promise<void>((resolve) => { calls++; count += 2; resolve(); }); console.log(calls, count);
class Gate {
  waiting: (() => void)[] = []; open: boolean = false;
  pass(): Promise<void> { return new Promise((resolve) => { if (this.open) { resolve(); } else { this.waiting.push(resolve); } }); }
  release(): void { this.open = true; for (const go of this.waiting) go(); this.waiting = []; }
}
const gate: rc<Gate> = new Gate();
async function worker(n: number, g: rc<Gate>): Promise<number> { await g.pass(); console.log("pasa", n); return n; }
async function gates(gate: rc<Gate>): Promise<void> {
const jobs = [worker(1, gate), worker(2, gate)]; console.log("esperan"); gate.release(); console.log("abierta");
console.log(await Promise.all(move(jobs)), await worker(3, gate));
}
await gates(gate);
