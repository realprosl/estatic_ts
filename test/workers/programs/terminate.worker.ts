import { parentPort } from "estatic:worker_threads";
let n: number = 0;
while (true) { n = n + 1; parentPort?.postMessage(n); await sleep(20); }
