import { EventEmitter } from "node:events";
const bus = new EventEmitter();
bus.on("x", (p: any) => console.log("x", p.id, p)); bus.emit("x", { id: 3, z: [1] });
bus.on("n", (a: any, b: any) => console.log(a + b)); bus.emit("n", 1, 2);
class Logger { private lines: any[] = []; log(level: string, ...args: any[]) { this.lines.push({ level, args }); console.log(level, ...args); } count(): number { return this.lines.length; } last(): any { return this.lines[this.lines.length - 1]; } }
const l = new Logger(); l.log("info", "a", { b: 1 }); l.log("warn", [1, 2], null, undefined); console.log(l.count(), l.last().args[0], l.last());
