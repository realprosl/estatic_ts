import { Worker, isMainThread, parentPort } from "estatic:worker_threads";
if (isMainThread) {
  const worker = new Worker(__filename, { resourceLimits: { stackSizeMb: 8 } });
  worker.on("message", (n: number): void => { console.log("recibe", n); if (n < 3) worker.postMessage(n + 1); });
  worker.on("exit", (code: number): void => { console.log("exit", code); });
} else {
  let got: number = 0;
  parentPort?.on("message", (n: number): void => { got = n; parentPort?.postMessage(n); });
  parentPort?.postMessage(0);
  while (got < 3) await sleep(1);
  parentPort?.close();
}
