import Plain, { Logger, made, type Level } from "./base.ts";
class Fancy extends Plain { private count: number = 0; constructor() { super("fancy"); } protected format(m: string): string { this.count++; return "*" + super.format(m.toUpperCase()) + "*"; } flush(): number { return super.flush() * 100 + this.count; } }
class Null extends Logger { flush(): number { return -1; } log(l: Level): this { return this; } }
const ls: Logger[] = [new Plain(), new Fancy(), new Null("nada")]; for (const l of ls) { l.log("info", "hola").log("warn"); console.log(l.dump(), l.flush(), l.name, l instanceof Plain); } console.log(made, ls);
