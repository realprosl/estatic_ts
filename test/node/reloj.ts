import { EventEmitter } from "node:events";
class Reloj extends EventEmitter { private n = 0; tic() { this.n++; this.emit("tic", this.n); return this; } }
const r = new Reloj(); r.on("tic", (n: number) => console.log("tic", n)); r.once("tic", (n: number) => console.log("una", n)); r.tic().tic(); console.log(r.listenerCount("tic"));
