import { Worker, isMainThread } from "estatic:worker_threads";
if (isMainThread) { const worker = new Worker(__filename); worker.unref(); console.log("fin del principal"); }
else { setInterval((): void => { }, 1000); }
