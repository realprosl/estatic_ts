// Host adapter only: build (with the seed) and execute the lexer demo.
// No lexical logic is implemented in this script.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { buildLoader } from "../modules/build.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const binary = await buildLoader(join(root, "build/compiler/lexer"), "compiler/lexer/demo.ts", true);
execFileSync(binary, process.argv.slice(2), { stdio: "inherit" });
