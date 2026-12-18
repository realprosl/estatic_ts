import { Worker, isMainThread, fail } from "estatic:worker_threads";
if (isMainThread) {
  const worker = new Worker(__filename);
  worker.on("error", (error: Error): void => { console.log("error:", error.message); });
  worker.on("exit", (code: number): void => { console.log("exit", code); });
} else { fail(new Error("no hay datos")); console.log("nunca"); }
