// Los pasos de .then van antes que cualquier temporizador ya vencido.
const log: string[] = [];
async function uno(): Promise<number> { return 1; }
function ocupa(ms: number): void { const fin = Date.now() + ms; while (Date.now() < fin) { } }
setTimeout(() => { log.push("t1"); }, 1); setTimeout(() => { log.push("t2"); }, 2);
let cadena: Promise<number> = uno(); for (let k = 0; k < 20; k++) cadena = cadena.then((v) => { log.push("p" + v); return v + 1; });
ocupa(10); const total = await cadena; log.push("fin" + total);
await new Promise<void>((r) => setTimeout(r, 20)); console.log(log.join(" "));
