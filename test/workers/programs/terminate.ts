import { Worker } from "estatic:worker_threads";
const worker = new Worker("./terminate.worker.ts");
let ticks: number = 0;
worker.once("message", (n: number): void => {
  console.log("primero", n);
  stop();
});
async function stop(): Promise<void> { const code: number = await worker.terminate(); console.log("terminado", code); }
worker.on("exit", (code: number): void => { console.log("exit", code); });
const timer = setInterval((): void => { ticks = ticks + 1; if (ticks == 3) { cancelTimer(timer); console.log("timer"); } }, 5);
