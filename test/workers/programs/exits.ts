// exitProcess acaba el worker esté donde esté, y ni catch ni finally lo ven, como process.exit en Node.
import { Worker, isMainThread, workerData } from "estatic:worker_threads";
import { exitProcess } from "estatic:process/args";
async function leave(code: number, wait: number): Promise<void> { if (wait > 0) await sleep(wait); exitProcess(code); }
if (isMainThread) {
  for (let which: number = 1; which <= 8; which = which + 1) {
    const worker = new Worker(__filename, { workerData: which });
    const code: number = await new Promise<number>((done) => { worker.on("exit", (n: number): void => { done(n); }); });
    console.log("exit", which, code);
  }
} else {
  const which: number = workerData as number; const kept: string = "x".repeat(4096);
  try {
    if (which == 1) exitProcess(11);
    if (which == 2) await leave(12, 1);
    if (which == 3) await leave(13, 0);
    if (which == 4) { leave(14, 0); }
    if (which == 5) { leave(15, 1); await sleep(5000); }
    if (which == 6) { setTimeout((): void => { exitProcess(16); }, 1); setTimeout((): void => { console.log("otro temporizador"); }, 1); pauseHere(20); await sleep(5000); }
    if (which == 7) await leave(17, 1).catch((e: Error): void => { console.log("catch", e.message); }).finally((): void => { console.log("finally"); });
    if (which == 8) await Promise.all([leave(18, 1), sleep(5000)]);
    console.log("sigue", which);
  } catch (e) { console.log("capturado", which); } finally { console.log("finally", which, kept.length); }
  console.log("vivo", which);
}
function pauseHere(ms: number): void { const start: number = Date.now(); while (Date.now() - start < ms) { } }
