import { parentPort, workerData } from "estatic:worker_threads";

const limit = workerData as number;
let total = 0;
for (let i = 0; i < limit; i++) total += i;
parentPort?.postMessage(total);
