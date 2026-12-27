import { spawnSync } from "node:child_process";
const [, , first, mode = "r"] = process.argv; console.log(first, mode); const [node] = process.argv; console.log(typeof node, `${first}`);
const ok = spawnSync("sh", ["-c", "exit 3"]); console.log(ok.status, ok.signal, ok.signal === null); const killed = spawnSync("sh", ["-c", "kill -9 $$"]); console.log(killed.status, killed.signal, killed.status === null);
