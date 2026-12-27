class Repo { protected log: string[] = [];
  async load(id: number): Promise<string> { await this.pause(); this.log.push("load " + id); return "r" + id; }
  protected async pause(): Promise<void> { await Promise.resolve(1); }
  *ids(): Generator<number> { yield 1; yield 2; }
  onDone: () => string = () => "base " + this.log.length;
  later(): () => string { return () => this.title() + "/" + this.log.join(); }
  title(): string { return "Repo"; }
  async all(): Promise<string[]> { const out: string[] = []; for (const id of this.ids()) out.push(await this.load(id)); return out; }
}
class Cached extends Repo { private cache: Map<number, string> = new Map<number, string>();
  async load(id: number): Promise<string> { const hit = this.cache.get(id); if (hit !== undefined) return hit + "*"; const v = await super.load(id); this.cache.set(id, v); return v; }
  *ids(): Generator<number> { yield* super.ids(); yield 2; yield 1; }
  title(): string { const f = () => super.title(); return "Cached" + f(); }
}
async function main(): Promise<void> {
  const rs: Repo[] = [new Repo(), new Cached()];
  for (const r of rs) { console.log(await r.all()); console.log(r.onDone(), r.later()()); }
  for (const r of rs) console.log(await r.load(7));
}
main();
