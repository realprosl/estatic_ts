import { parentPort, workerData } from "estatic:worker_threads";
interface Settings { prefix: string; limits: number[]; }
interface Task { id: number; words: string[]; note?: string; }
const settings = workerData as Settings;
parentPort?.on("message", (task: Task): void => {
  if (task.id < 0) { parentPort?.close(); return; }
  const counts: Map<string, number> = new Map<string, number>();
  for (const word of task.words) counts.set(settings.prefix + word, (counts.get(settings.prefix + word) ?? 0) + 1);
  const unique: Set<number> = new Set<number>(); for (const n of settings.limits) unique.add(n);
  parentPort?.postMessage({ id: task.id, counts: counts, unique: unique, ok: task.words.length > 0 || (task.note ?? "") == "vacío" });
});
