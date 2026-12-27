import * as readline from "node:readline/promises"; import { stdin, stdout } from "node:process";
const rl = readline.createInterface({ input: stdin, output: stdout }); const a = await rl.question("uno: "); console.log(a.toUpperCase()); rl.close();
