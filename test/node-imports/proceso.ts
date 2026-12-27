// Las globales de Node (process, Buffer) y node:child_process.
import { execSync, spawnSync, execFileSync } from "node:child_process";
import { env } from "node:process";
import { Buffer as Bytes } from "node:buffer";

console.log(process.argv.length, process.argv.slice(2).length, process.argv[2] ?? "nada", process.cwd().length > 0, process.pid > 0, process.platform.length > 0);
const command = process.argv[2]; if (!command) console.log("sin orden");
process.env.ETS_UNO = "1"; process.env["ETS_DOS"] = "dos"; const name = "ETS_DOS";
console.log(process.env.ETS_UNO, process.env[name], env.ETS_UNO, process.env.ETS_NADA === undefined, process.env.ETS_NADA ?? "falta", process.env.ETS_NADA || "vacía", process.env.ETS_UNO === "1", process.env.ETS_NADA !== "1");
if (process.env.ETS_UNO) console.log("está"); if (!process.env.ETS_NADA) console.log("no está"); delete process.env["ETS_UNO"]; console.log(process.env.ETS_UNO === undefined);
const { HOME, ETS_FALTA = "defecto", ETS_DOS: two } = process.env; console.log(HOME !== undefined, ETS_FALTA, two);
process.stdout.write("sin salto\n"); console.info("info");
console.log(execSync("echo hola", { encoding: "utf8" }).trim(), execSync("printf abc").toString(), execSync("cat", { input: "entrada", encoding: "utf8" }), execSync("pwd", { cwd: "/", encoding: "utf8" }).trim(), execSync("echo $QUE", { env: { QUE: "algo" }, encoding: "utf8" }).trim());
console.log(execFileSync("printf", ["%s-%s", "a", "b"], { encoding: "utf8" }));
const good = spawnSync("sh", ["-c", "echo fuera; echo dentro >&2; exit 3"], { encoding: "utf8" }); console.log(good.status, good.stdout.trim(), good.stderr.trim(), good.error === undefined); if (good.status !== 0) console.log("mal");
const missing = spawnSync("no-existe-esta-orden", [], { encoding: "utf8" }); if (missing.error) console.log(missing.error.message, (missing.error as NodeJS.ErrnoException).code);
const killed = spawnSync("sh", ["-c", "kill -TERM $$"]); console.log(killed.signal, killed.status === 0);
try { execSync("exit 4", { stdio: "pipe" }); } catch (e: any) { console.log(e.message, e.status); }
try { execSync("echo mal >&2; exit 5", { stdio: "pipe" }); } catch (e) { console.log((e as Error).message); }
try { execFileSync("no-existe-esta-orden", []); } catch (e: any) { console.log(e.code, e.message); }
const bytes = Buffer.from("añ€", "utf8"); console.log(bytes.length, bytes.toString("hex"), bytes.toString("base64"), Bytes.from("YcOx", "base64").toString(), Buffer.concat([bytes, Buffer.from("ff", "hex")]).toString(), Buffer.byteLength("ñ"), Buffer.from("61", "hex").equals(Buffer.from("a")));
process.exitCode = 7;
