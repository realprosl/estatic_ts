import * as readline from "readline";
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
rl.question("nombre? ", (name) => { console.log("hola", name); let n = 0; rl.on("line", (line) => { n += line.length; console.log(line); }); rl.on("close", () => { console.log("cerrado", n); }); });
