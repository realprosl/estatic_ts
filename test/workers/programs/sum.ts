import { Worker } from "estatic:worker_threads";

const worker = new Worker("./sum.worker.ts", { workerData: 1000000 });
worker.on("online", () => { console.log("online"); });
worker.on("message", (total: number) => { console.log(total); });
worker.on("error", (error: Error) => { console.log(error.message); });
worker.on("exit", (code: number) => { console.log("fin " + code); });
