abstract class Task2<I, O> { protected runs: number = 0; abstract work(x: I): Promise<O>; async exec(x: I): Promise<O> { this.runs++; const r = await this.work(x); this.after(r); return r; } protected after(_r: O): void {} count(): number { return this.runs; } }
class Len extends Task2<string, number> { async work(x: string): Promise<number> { return x.length; } protected after(r: number): void { console.log("len", r); } }
class Twice<T> extends Task2<T, T[]> { async work(x: T): Promise<T[]> { return [x, x]; } }
class Loud<T> extends Twice<T> { async work(x: T): Promise<T[]> { const r = await super.work(x); r.push(x); return r; } }
async function go(): Promise<void> { const l = new Len(); console.log(await l.exec("hola"), await l.exec("a"), l.count()); const ts: Task2<number, number[]>[] = [new Twice<number>(), new Loud<number>()]; for (const t of ts) console.log(await t.exec(4)); }

async function juntas(): Promise<void> { const ts: Task2<string, number>[] = [new Len(), new Len()]; console.log(await Promise.all(ts.map((t) => t.exec("xyz")))); }
async function main(): Promise<void> { await go(); await juntas(); }
main();
