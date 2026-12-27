import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";

interface Item { id: number; name: string; tags: string[]; done?: boolean }
class NotFound extends Error { constructor(public id: number) { super(`no existe ${id}`); this.name = "NotFound"; } }

class Store {
  private items = new Map<number, Item>(); private next = 1;
  constructor(private file: string) { }
  add(name: string, ...tags: string[]) { const item = { id: this.next++, name, tags } as Item; this.items.set(item.id, item); return item; }
  get(id: number) { const item = this.items.get(id); if (!item) throw new NotFound(id); return item; }
  save() { writeFileSync(this.file, JSON.stringify([...this.items.values()])); return this; }
  load() { return JSON.parse(readFileSync(this.file, "utf8")) as Item[]; }
}

const dir = mkdtempSync(path.join(os.tmpdir(), "tienda-"));
const store = new Store(path.join(dir, "datos.json"));
const pan = store.add("pan", "comida"); store.add("jabón");
pan.done = true; store.get(1).tags.push("diario");
console.log(store.save().load().map((x) => `${x.id}:${x.name}:${x.tags.join("+")}:${x.done ?? false}`));
try { store.get(9); } catch (e) { if (e instanceof NotFound) console.log(e.name, e.message, e.id); else throw e; }
try { readFileSync(path.join(dir, "otro")); } catch (e) { console.log((e as NodeJS.ErrnoException).code); }
rmSync(dir, { recursive: true });
const wait = (ms: number) => new Promise<number>((done) => setTimeout(() => done(ms), ms));
const times = await Promise.all([3, 1, 2].map(async (ms) => (await wait(ms)) * 2));
console.log(times, Math.max(...times), process.argv.length > 1);
