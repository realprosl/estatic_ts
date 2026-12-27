import { readFileSync, writeFileSync, existsSync, unlinkSync } from "node:fs"; import path from "node:path"; import os from "node:os";
interface Options { port: number; host: string; db: { url: string; pool?: number }; plugins: string[] }
const defaults: Options = { port: 3000, host: "localhost", db: { url: "mem" }, plugins: [] };
function load(file: string): Partial<Options> { if (!existsSync(file)) return {}; try { return JSON.parse(readFileSync(file, "utf8")); } catch (e) { console.log("bad", e instanceof SyntaxError); return {}; } }
const f = path.join(os.tmpdir(), "cfg-any-test.json"); writeFileSync(f, JSON.stringify({ port: 8080, db: { url: "pg", pool: 3 }, plugins: ["a"] }, null, 2));
const cfg: Options = { ...defaults, ...load(f) }; console.log(cfg, cfg.db.pool); writeFileSync(f, "{bad"); console.log(load(f)); unlinkSync(f); console.log(load(f));
const env: Record<string, any> = { A: "1", B: undefined }; const num = (v: any, d: number): number => { const n = Number(v); return Number.isNaN(n) ? d : n; }; console.log(num(env.A, 5), num(env.B, 7), num("zz", 8), parseInt(env.A) + 1, isNaN(env.A as any), String(env.A).padStart(3, "0"));
const parsed = JSON.parse('{"a":[{"b":1.5e3,"c":"\\u00e9\\n"}],"d":-0.5}'); console.log(parsed.a[0].b, parsed.a[0].c, parsed.d, JSON.stringify(parsed)); try { JSON.parse("{a"); } catch (e: any) { console.log(e.name); }
