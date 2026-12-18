import { Worker, isMainThread, parentPort, workerData, threadId } from "estatic:worker_threads";
let counter: number = 10;
if (isMainThread) {
  counter = counter + 1;
  const worker = new Worker(__filename, { workerData: 7 });
  worker.on("message", (text: string): void => { console.log("principal:", text, counter); });
  worker.on("exit", (code: number): void => { console.log("salida", code); });
  console.log("principal", threadId);
} else {
  const n = workerData as number;
  counter = counter + n;
  parentPort?.postMessage("hilo " + threadId + " cuenta " + counter);
}
