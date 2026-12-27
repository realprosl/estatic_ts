async function api(path: string): Promise<any> { return { data: { items: [{ id: 1, tags: ["a"] }, { id: 2 }] }, path }; }
async function main() {
  const r = await api("/x"); const items = r.data.items; console.log(r.path, items.length, items.map((i: any) => i.id));
  for (const { id, tags = [] } of items) console.log(id, tags);
  const list: Array<{ id: number }> = items; console.log(list[0].id);
  const x: any = Promise.resolve(3); console.log(await x + 1);
  const all = await Promise.all([api("a"), api("b")]); console.log(all.map(a => a.path));
}
main();
type Ctx = { state: any; body?: any }; type Next = () => Promise<void>;
const stack: ((ctx: Ctx, next: Next) => Promise<void>)[] = [];
const use = (f: (ctx: Ctx, next: Next) => Promise<void>) => { stack.push(f); };
use(async (ctx, next) => { ctx.state.user = { name: "u" }; await next(); ctx.body.done = true; });
use(async (ctx, next) => { ctx.body = { hi: ctx.state.user.name }; await next(); });
const run = async (ctx: Ctx) => { const go = async (i: number): Promise<void> => { if (i < stack.length) await stack[i](ctx, () => go(i + 1)); }; await go(0); return ctx; };
run({ state: {} }).then(c => console.log(c));
