import { promises as fs } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os";
enum Status { Todo = "todo", Done = "done" }
type Task = { id: number; title: string; status: Status; due?: Date };
class Repo { constructor(private readonly path: string) {} async all(): Promise<Task[]> { try { return JSON.parse(await fs.readFile(this.path, "utf8")) as Task[]; } catch { return []; } } async save(tasks: Task[]) { await fs.writeFile(this.path, JSON.stringify(tasks, null, 2)); } }
async function main() { const repo = new Repo(join(tmpdir(), `t-${process.pid}.json`)); const list = await repo.all(); console.log(list.length); list.push({ id: 1, title: "a", status: Status.Todo }); list.push({ id: 2, title: "b", status: Status.Done }); await repo.save(list);
  const again = await repo.all(); const byStatus = { [Status.Todo]: 0, [Status.Done]: 0 }; for (const t of again) byStatus[t.status]++; console.log(byStatus, again.find((t) => t.id === 2)?.title, again.map(({ id, title }) => `${id}. ${title}`)); await fs.unlink(join(tmpdir(), `t-${process.pid}.json`)); }
main().then(() => console.log("listo")).catch((e) => { console.error(e); process.exit(1); });
