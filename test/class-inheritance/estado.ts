// Máquina de estados, observadores y herencia con static y constantes.
type Listener = (name: string) => void;
class Emitter { private listeners: Map<string, Listener[]> = new Map<string, Listener[]>();
  on(event: string, f: Listener): this { const list = this.listeners.get(event) ?? []; list.push(f); this.listeners.set(event, list); return this; }
  emit(event: string, data: string): boolean { const list = this.listeners.get(event); if (list === undefined) return false; for (const f of list) f(data); return true; } }
class State { constructor(protected machine: Machine) {} enter(): void {} next(): State { return this; } get(): string { return "state"; } }
class Idle extends State { next(): State { return new Busy(this.machine, 2); } get(): string { return "idle"; } }
class Busy extends State { constructor(machine: Machine, private left: number) { super(machine); } enter(): void { this.machine.emit("busy", "left " + this.left); } next(): State { return this.left > 0 ? new Busy(this.machine, this.left - 1) : new Idle(this.machine); } get(): string { return "busy" + this.left; } }
class Machine extends Emitter { static made: number = 0; static create(): Machine { Machine.made++; return new Machine(); } state: State = new Idle(this); step(): void { this.state = this.state.next(); this.state.enter(); this.emit("change", this.state.get()); } }
class Loud extends Machine { static create(): Loud { const l = new Loud(); super.create(); return l; } emit(event: string, data: string): boolean { return super.emit(event, data.toUpperCase()); } }
for (const m of [Machine.create(), Loud.create()]) { m.on("busy", (d) => console.log("  busy", d)).on("change", (s) => console.log("->", s)); for (let i = 0; i < 5; i++) m.step(); }
console.log(Machine.made, Loud.made);
