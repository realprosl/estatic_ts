// reject y errores dentro de la función: se compila con --exceptions.
const wait = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });
function fetchIt(n: number): Promise<string> { return new Promise((resolve, reject) => { setTimeout(() => { if (n < 0) { reject(new RangeError("neg " + n)); } else { resolve("v" + n); } }, 2); }); }
for (const n of [1, -1]) { try { console.log(await fetchIt(n)); } catch (e) { console.log(e.name, e.message); } }
try { await new Promise<void>((resolve) => { throw new Error("en el ejecutor"); }); } catch (e) { console.log(e.message); }
try { await new Promise<void>((resolve, reject) => { reject(new Error("primero")); reject(new Error("segundo")); resolve(); }); } catch (e) { console.log(e.message); }
function timeout<T>(work: Promise<T>, ms: number): Promise<T> { return Promise.race([move(work), new Promise<T>((_, reject) => { setTimeout(() => reject(new Error("tarde")), ms); })]); }
console.log(await timeout(fetchIt(5), 50));
try { console.log(await timeout(new Promise<string>((resolve) => { }), 5)); } catch (e) { console.log(e.message); }
console.log("fin");

await wait(20);
