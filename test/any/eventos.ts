import { EventEmitter } from "node:events"; import assert from "node:assert"; import { isDeepStrictEqual, inspect } from "node:util";
class Store extends EventEmitter { state: any; constructor(initial: any) { super(); this.state = initial; } dispatch(action: { type: string; payload?: any }) { const prev = this.state; this.state = reducer(prev, action); this.emit("change", this.state, prev); return action; } }
function reducer(state: any, action: { type: string; payload?: any }): any { switch (action.type) { case "add": return { ...state, items: [...state.items, action.payload] }; case "clear": return { ...state, items: [] }; default: return state; } }
const s = new Store({ items: [], user: null }); s.on("change", (now: any, old: any) => console.log(old.items.length, "->", now.items.length, now === old));
s.dispatch({ type: "add", payload: { id: 1 } }); s.dispatch({ type: "add", payload: "x" }); s.dispatch({ type: "nada" }); s.dispatch({ type: "clear" }); console.log(s.state);
const a: any = { x: [1, { y: 2 }] }; const b: any = JSON.parse(JSON.stringify(a)); assert.deepStrictEqual(a, b); console.log(isDeepStrictEqual(a, b), inspect(a)); b.x[1].y = 3; console.log(isDeepStrictEqual(a, b));
try { assert.deepStrictEqual(a, b); } catch (e) { console.log(e instanceof Error); }
