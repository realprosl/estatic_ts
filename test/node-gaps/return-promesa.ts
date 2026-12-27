class Q { n = 1; async one(): Promise<number> { return this.n; } async two(): Promise<number> { return this.one(); } }
const q = new Q(); console.log(await q.two()); const g = async (x: number) => q2(x); async function q2(x: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, 1)); return x * 2; } console.log(await g(4));
async function v(): Promise<void> { return w(); } async function w(): Promise<void> { console.log("w"); } await v(); const t = async (b: boolean) => { if (b) return q2(1); return 7; }; console.log(await t(true), await t(false));
async function z(b: boolean): Promise<number> { return b ? q2(3) : q2(5); } console.log(await z(true), await z(false));
