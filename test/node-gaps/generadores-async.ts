class S { n = 3; async *stream(): AsyncGenerator<number> { for (let i = 0; i < this.n; i++) { await espera(1); yield i; } }
  static async *otro(): AsyncGenerator<string> { yield "a"; await espera(1); yield "b"; }
  async total(): Promise<number> { let s = 0; for await (const x of this.stream()) s += x; return s; }
  async *doble(): AsyncGenerator<number> { for await (const x of this.stream()) yield x * 2; } }
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function main(): Promise<void> { const s = new S(); for await (const x of s.stream()) console.log(x); for await (const x of S.otro()) console.log(x); console.log(await s.total()); for await (const x of s.doble()) console.log(x); }
main();
