import { strict as assert } from "assert"; import { equal } from "node:assert/strict";
assert.equal(1, 1); assert.deepEqual({ a: 1 }, { a: 1 }); equal("a", "a"); try { equal(1, 2); } catch (e) { console.log((e as Error).message); }
