type Token = { type: "num"; value: number } | { type: "op"; value: string };
function tokenize(src: string): Token[] {
  const out: Token[] = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/\d/.test(c)) { let s = ""; while (i < src.length && /[\d.]/.test(src[i])) s += src[i++]; out.push({ type: "num", value: parseFloat(s) }); continue; }
    if ("+-*/()".includes(c)) { out.push({ type: "op", value: c }); i++; continue; }
    throw new SyntaxError(`carácter ${c} en ${i}`);
  }
  return out;
}
class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}
  private peek() { return this.tokens.at(this.pos); }
  private eat(op: string) { const t = this.peek(); if (t && t.type === "op" && t.value === op) { this.pos++; return true; } return false; }
  expr(): number { let v = this.term(); for (;;) { if (this.eat("+")) v += this.term(); else if (this.eat("-")) v -= this.term(); else return v; } }
  term(): number { let v = this.atom(); for (;;) { if (this.eat("*")) v *= this.atom(); else if (this.eat("/")) v /= this.atom(); else return v; } }
  atom(): number { if (this.eat("(")) { const v = this.expr(); if (!this.eat(")")) throw new SyntaxError("falta )"); return v; } if (this.eat("-")) return -this.atom(); const t = this.tokens.at(this.pos++); if (!t || t.type !== "num") throw new SyntaxError("se esperaba un número"); return t.value; }
}
for (const src of ["1 + 2 * 3", "(1 + 2) * -3", "2 * (3", "4 $ 2", "10 / 4"]) { try { console.log(src, "=", new Parser(tokenize(src)).expr()); } catch (e) { console.log(src, "->", (e as Error).name, (e as Error).message); } }
