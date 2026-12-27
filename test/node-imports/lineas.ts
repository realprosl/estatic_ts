import readline, { createInterface } from "node:readline";
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity }); let count = 0;
for await (const line of rl) { count++; if (line === "fin") break; console.log(count, JSON.stringify(line)); }
console.log("total", count);
