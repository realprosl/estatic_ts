// node:fs/promises, fs.promises y node:timers/promises.
import { readFile, writeFile, mkdir, readdir, stat, rm, mkdtemp } from "node:fs/promises";
import fsp from "fs/promises";
import fs, { promises } from "node:fs";
import { join } from "node:path"; import os from "node:os";
import { setTimeout as wait } from "node:timers/promises";

const root = await mkdtemp(join(os.tmpdir(), "ets-node-"));
await mkdir(join(root, "a/b"), { recursive: true }); await writeFile(join(root, "a/uno.txt"), "hola"); await fsp.appendFile(join(root, "a/uno.txt"), " mundo"); await fs.promises.writeFile(join(root, "dos.json"), "[1,2]");
console.log(await readFile(join(root, "a/uno.txt"), "utf8"), (await promises.readFile(join(root, "dos.json"))).toString(), (await stat(join(root, "a"))).isDirectory());
console.log((await readdir(root)).join(","), (await readdir(join(root, "a"), { withFileTypes: true })).map((entry) => entry.name + entry.isDirectory()).join(","));
async function load(name: string): Promise<string> { const text = await readFile(join(root, name), "utf8"); return text.toUpperCase(); }
try { await load("nada"); } catch (e) { if (e instanceof Error) console.log(e.name, e.message.split(root).join("~")); console.log((e as NodeJS.ErrnoException).code); }
try { await load("nada"); } catch (err: any) { if (err.code === "ENOENT") console.log("no está"); else throw err; } finally { console.log("fin"); }
try { throw new Error("otro"); } catch (err: any) { console.log(err.code === undefined, err.code !== "ENOENT"); }
const all = await Promise.all([load("a/uno.txt"), load("dos.json")]); console.log(all.join("|"));
await wait(2); console.log(await wait(1, "valor")); await rm(root, { recursive: true }); console.log(fs.existsSync(root));
