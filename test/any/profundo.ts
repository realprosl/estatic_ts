function deepClone(x: any): any { if (x === null || typeof x !== "object") return x; if (Array.isArray(x)) return x.map(deepClone); const out: any = {}; for (const k of Object.keys(x)) out[k] = deepClone(x[k]); return out; }
function deepEqual(a: any, b: any): boolean {
  if (a === b) return true; if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  const ka = Object.keys(a); const kb = Object.keys(b); if (ka.length !== kb.length) return false; return ka.every(k => deepEqual(a[k], b[k]));
}
function merge(target: any, ...sources: any[]): any { for (const s of sources) for (const k in s) { if (s[k] && typeof s[k] === "object" && !Array.isArray(s[k])) target[k] = merge(target[k] ?? {}, s[k]); else target[k] = s[k]; } return target; }
const o = { a: 1, b: { c: [1, 2, { d: "x" }] }, e: null };
const c = deepClone(o); console.log(c, c === o, deepEqual(c, o)); c.b.c[2].d = "y"; console.log(o.b.c[2], deepEqual(c, o));
console.log(merge({}, { a: 1, n: { x: 1 } }, { n: { y: 2 }, l: [1] }));
const log = (...args: any[]) => console.log("[log]", ...args); log("a", 1, { z: 1 }, [1, "b"]); log();
function render(tpl: string, data: any): string { let out = tpl; for (const k of Object.keys(data)) out = out.replace("{" + k + "}", String(data[k])); return out; }
console.log(render("Hola {name}, {age}", { name: "Ana", age: 3 }));
const handlers: Record<string, (...args: any[]) => any> = { add: (a: number, b: number) => a + b, up: (s: string) => s.toUpperCase() };
console.log(handlers["add"](1, 2), handlers.up("x"));
const list: any[] = [3, "a", { k: 1 }]; list.push(4); console.log(list.map(x => typeof x), list.filter(x => typeof x === "number").reduce((a, b) => a + b, 0), list.includes("a"), list.indexOf(4), list.slice(1, 3), list.join("-"));
const nums: number[] = [3, 1, 2]; const view: any = nums; view.push(9); view.sort(); console.log(nums, view === nums);
class P { x = 1; get() { return this.x; } add(n: number) { this.x += n; return this; } }
const p: any = new P(); console.log(p.get(), p.add(4).get(), p.x, p); p.x = 10; console.log(p.x++, p.x, --p.x);
try { p.nope(); } catch (e: any) { console.log(e.name, e.message); }
try { const u: any = undefined; u.foo; } catch (e) { console.log((e as Error).message); }
try { const u: any = null; u.foo(); } catch (e) { console.log((e as Error).message); }
