// El JSON global: parse da el valor (o lanza) y stringify admite null como replacer.
import { writeFileSync, readFileSync, unlinkSync, existsSync } from "node:fs"; import path from "node:path"; import { tmpdir } from "node:os";
interface Config { name: string; port?: number; tags: string[] }
const file = path.join(tmpdir(), `ets-node-json-${process.pid}.json`);
const first: Config = { name: "mio", tags: ["a", "b"] }; writeFileSync(file, JSON.stringify(first, null, 2) + "\n");
function load(from: string): Config { const data = JSON.parse(readFileSync(from, "utf8")) as Config; return { ...data, port: data.port ?? 3000 }; }
const config = load(file); console.log(config.name, config.port, config.tags.length, JSON.stringify(first), readFileSync(file, "utf8").split("\n").length);
const typed: Config = JSON.parse('{"name":"z","tags":[]}'); console.log(typed.name, typed.tags.length, JSON.stringify([1, 2]), JSON.stringify({ ok: true }));
try { JSON.parse("{") as Config; } catch (e) { console.log((e as Error).name, e instanceof SyntaxError); }
unlinkSync(file); console.log(existsSync(file));
