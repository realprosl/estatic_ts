class Widget { protected children: Widget[] = []; handlers: (() => string)[] = []; readonly id: string;
  constructor(id: string) { this.id = id; this.setup(); this.handlers.push(() => this.render()); }
  protected setup(): void { console.log("setup", this.id); }
  add(...ws: Widget[]): this { for (const w of ws) this.children.push(w); return this; }
  render(depth: number = 0): string { return "  ".repeat(depth) + this.label() + "\n" + this.children.map((c) => c.render(depth + 1)).join(""); }
  label(): string { return this.id; } self(): Widget { return this; } }
class Button extends Widget { clicks: number = 0; onClick: () => void = () => { this.clicks++; };
  constructor(text: string) { super("btn:" + text); this.handlers.push(() => { this.onClick(); return "+" + this.clicks; }); }
  protected setup(): void { super.setup(); console.log("button listo", this.id); }
  label(): string { const up = (s: string): string => s + super.label(); return up("[" + this.clicks + "]"); } }
class Link extends Button { render(depth: number = 3): string { return "link " + super.render(depth); } }
const b = new Button("ok"); const l = new Link("ir"); const root = new Widget("root").add(b, l, new Widget("x").add(new Link("dentro")));
b.onClick(); b.onClick(); l.clicks = 5; console.log(root.render()); console.log(l.render()); for (const h of [...b.handlers, ...l.handlers]) console.log(h());
const later: Widget[] = [root, b, l]; console.log(later.map((w) => w.self().label()).join(" "), b.self() === b);
let n = 0; class Counter extends Widget { constructor() { super("c" + n); n++; } } new Counter(); new Counter(); console.log(n);
