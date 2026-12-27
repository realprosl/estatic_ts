export type Level = "info" | "warn"; const prefix: string = "log"; export let made: number = 0;
function stamp(l: Level): string { return prefix + ":" + l; }
export abstract class Logger { protected lines: string[] = []; constructor(readonly name: string = "raíz") { made++; } log(l: Level, m: string = stamp(l)): this { this.lines.push(stamp(l) + " " + this.format(m)); return this; } protected format(m: string): string { return `[${this.name}] ${m}`; } abstract flush(): number; dump(): string { return this.lines.join(";"); } }
export default class Plain extends Logger { flush(): number { const n = this.lines.length; this.lines = []; return n; } }
