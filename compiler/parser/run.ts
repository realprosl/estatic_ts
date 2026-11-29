// Host adapter: the native lexer supplies tokens; only the ETS parser runs in the binary.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { buildLoader } from "../modules/build.ts";
import { lex, useLexer } from "./template-tokens.ts";
import { transportTokens } from "./token-transport.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
useLexer(await buildLoader(join(root, "build/compiler/lexer"), "compiler/lexer/demo.ts", true));
const binary = await buildLoader(join(root, "build/compiler/parser"), "compiler/parser/demo.ts", true);
const source = process.argv[2];
const args = source === undefined ? [] : transportTokens(lex(source));
execFileSync(binary, args, { stdio: "inherit" });
