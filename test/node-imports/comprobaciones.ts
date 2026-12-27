import assert, { strictEqual, AssertionError } from "node:assert";
function fails(run: () => void): void { try { run(); console.log("no falla"); } catch (e) { console.log(e instanceof AssertionError, (e as Error).name, JSON.stringify((e as Error).message)); } }
interface P { id: number; tags: string[]; o?: { a: number } }
const p: P = { id: 1, tags: ["a"] };
assert(true); assert.ok("x"); assert.equal(1, 1); strictEqual("a", "a"); assert.deepStrictEqual(p, { id: 1, tags: ["a"] }); assert.deepEqual([1, 2], [1, 2]); assert.notStrictEqual(1, 2); assert.strictEqual(NaN, NaN);
assert.deepStrictEqual(new Map([["a", [1]]]), new Map([["a", [1]]])); assert.notDeepStrictEqual(p, { id: 2, tags: ["a"] }); assert.match("abc", /b/); assert.throws(() => { throw new Error("boom"); }); assert.throws(() => { throw new Error("boom"); }, /boom/); assert.throws(() => { throw new Error("boom"); }, { message: "boom", name: "Error" }); assert.doesNotThrow(() => 1);
fails(() => { assert(1 > 2, "uno no es mayor"); }); fails(() => { assert.strictEqual(1, 2); }); fails(() => { assert.strictEqual("un texto largo", 25); });  fails(() => { assert.strictEqual("a", "b"); }); fails(() => { assert.strictEqual(1, 2, "distintos"); }); fails(() => { assert.notStrictEqual(3, 3); });
fails(() => { assert.equal(1, 2); }); fails(() => { assert.throws(() => 1); }); fails(() => { assert.match("abc", /z/); }); fails(() => { assert.fail("mal"); }); try { assert.deepStrictEqual(p, { id: 1, tags: ["b"] }, "etiquetas"); } catch (e) { console.log((e as Error).message.split("\n")[0]); } fails(() => { assert.strictEqual(0, -0); });
async function bad(): Promise<number> { throw new Error("async"); } await assert.rejects(bad()); await assert.rejects(bad(), /async/); await assert.rejects(bad(), { message: "async" });
