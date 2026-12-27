const log: string[] = [];
async function main(): Promise<void> { log.push("a"); await Promise.resolve(0); log.push("b"); await Promise.resolve(); log.push("c"); }
async function otra(id: string): Promise<string> { for (let k = 0; k < 3; k++) { log.push(id + k); await null_(); } return id; }
async function null_(): Promise<void> { }
main(); log.push("sync");
const r = await Promise.all([otra("x"), otra("y")]); log.push(r.join(""));
otra("z").then((v) => { log.push("then" + v); }); log.push("fin"); await new Promise<void>((done) => setTimeout(done, 5)); console.log(log.join(" "));
