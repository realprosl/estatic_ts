
async function* a(): AsyncGenerator<number> { yield 1; yield 2; yield 3; } async function* b(): AsyncGenerator<number | string> { yield* a(); yield* ["x", "y"]; yield "fin"; }
const out: string[] = []; for await (const v of b()) out.push(String(v)); console.log(out.join());  function* h(): Generator<number> { for (let i = 0; ; i++) yield i; } const k = h(); for (const v of k) if (v > 2) break; console.log(k.next().done);
