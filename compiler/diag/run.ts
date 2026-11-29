// Host I/O/build only. Lexing, template expansion and parsing run in native ETS.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { buildLoader } from "../modules/build.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
if (args.length > 2 || (args[0] === "--file" && args.length !== 2) || (args.length === 2 && args[0] !== "--file")) {
  console.error("Usage: npm run bootstrap:frontend -- [source | --file path]"); process.exit(2);
}
const file = args[0] === "--file" ? resolve(args[1]) : "<input>";
const source = args[0] === "--file" ? readFileSync(file, "utf8") : args[0];
const binary = await buildLoader(join(root, "build/compiler/diag"), "compiler/diag/demo.ts", true);
execFileSync(binary, source === undefined ? [] : [source, file], { stdio: "inherit" });
