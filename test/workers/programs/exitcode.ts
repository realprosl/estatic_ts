import { exitProcess } from "estatic:process/args";
import { Worker, isMainThread } from "estatic:worker_threads";
if (isMainThread) {
  const worker = new Worker(__filename);
  worker.on("exit", (code: number): void => { console.log("exit", code); });
} else { exitProcess(3); console.log("nunca"); }
