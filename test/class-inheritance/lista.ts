// Árbol de expresiones y visitante.
abstract class Expr { abstract eval(env: Map<string, number>): number; abstract show(): string; plus(o: Expr): Expr { return new Bin("+", this, o); } simplify(): Expr { return this; } }
class Num extends Expr { constructor(readonly v: number) { super(); } eval(_env: Map<string, number>): number { return this.v; } show(): string { return String(this.v); } }
class Var extends Expr { constructor(readonly name: string) { super(); } eval(env: Map<string, number>): number { return env.get(this.name) ?? 0; } show(): string { return this.name; } }
class Bin extends Expr { constructor(readonly op: string, readonly l: Expr, readonly r: Expr) { super(); }
  eval(env: Map<string, number>): number { const a = this.l.eval(env); const b = this.r.eval(env); return this.op === "+" ? a + b : a * b; }
  show(): string { return "(" + this.l.show() + this.op + this.r.show() + ")"; }
  simplify(): Expr { const l = this.l.simplify(); const r = this.r.simplify(); if (l instanceof Num && r instanceof Num) return new Num(new Bin(this.op, l, r).eval(new Map<string, number>())); if (this.op === "*" && l instanceof Num && l.v === 1) return r; return new Bin(this.op, l, r); } }
const e = new Bin("*", new Num(2), new Num(3)).plus(new Bin("*", new Num(1), new Var("x"))); const env = new Map<string, number>(); env.set("x", 10);
console.log(e.show(), e.eval(env), e.simplify().show(), e.simplify()); 
