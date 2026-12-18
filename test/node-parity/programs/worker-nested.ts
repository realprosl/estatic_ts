import { Worker, isMainThread, parentPort, workerData } from "estatic:worker_threads";
if (isMainThread) {
  const worker = new Worker(__filename, { workerData: 3 });
  worker.on("message", (sum: number): void => { console.log("suma", sum); });
} else {
  const depth = workerData as number;
  if (depth == 0) parentPort?.postMessage(1);
  else {
    const child = new Worker(__filename, { workerData: depth - 1 });
    child.on("message", (n: number): void => { parentPort?.postMessage(n + depth); });
  }
}
