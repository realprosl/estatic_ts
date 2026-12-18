import { Worker } from "estatic:worker_threads";
interface Job { id: number; words: string[]; note?: string; }
interface Result { id: number; counts: Map<string, number>; unique: Set<number>; ok: boolean; }
const worker = new Worker("./objects.worker.ts", { name: "contador", workerData: { prefix: "w-", limits: [1, 2, 3] } });
let pending: number = 3;
worker.on("online", (): void => { console.log("online"); });
worker.on("message", (r: Result): void => {
  console.log(r.id, r.counts.size, r.counts.get("w-a") ?? -1, r.unique.has(2), r.ok);
  pending = pending - 1;
  if (pending == 0) worker.postMessage(stop);
});
worker.on("exit", (code: number): void => { console.log("exit", code); });
const stop: Job = { id: -1, words: [] };
const second: Job = { id: 2, words: [], note: "vacío" };
const first: Job = { id: 1, words: ["a", "b", "a"] };
worker.postMessage(first);
worker.postMessage(second);
worker.postMessage({ id: 3, words: ["ñandú €"] });
