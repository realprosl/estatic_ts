type TokenType = "num" | "op" | "lparen" | "rparen" | "id";
interface Token { type: TokenType; value: string; pos: number }
type Expr =
  | { kind: "num"; value: number }
  | { kind: "var"; name: string }
  | { kind: "bin"; op: string; left: Expr; right: Expr }
  | { kind: "neg"; expr: Expr };

class ParseError extends Error {
  constructor(message: string, public readonly pos: number) { super(message); this.name = "ParseError"; }
}
function* tokenize(src: string): Generator<Token> {
  const re = /\s*(?:(\d+(?:\.\d+)?)|([a-z]\w*)|([-+*\/^()]))/y;
  while (re.lastIndex < src.length) {
    const pos = re.lastIndex;
    const m = re.exec(src);
    if (!m) throw new ParseError(`carácter inesperado '${src[pos]}'`, pos);
    if (m[1]) yield { type: "num", value: m[1], pos };
    else if (m[2]) yield { type: "id", value: m[2], pos };
    else yield { type: m[3] === "(" ? "lparen" : m[3] === ")" ? "rparen" : "op", value: m[3], pos };
  }
}
const PREC: { [op: string]: number } = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
class Parser {
  private i = 0;
  private constructor(private tokens: Token[]) {}
  static parse(src: string): Expr {
    const p = new Parser([...tokenize(src)]);
    const e = p.expr(0);
    if (p.peek()) throw new ParseError("sobra texto", p.peek()!.pos);
    return e;
  }
  private peek(): Token | undefined { return this.tokens[this.i]; }
  private next(): Token {
    const t: Token | undefined = this.tokens[this.i++];
    if (!t) throw new ParseError("fin inesperado", -1);
    return t;
  }
  private expr(min: number): Expr {
    let left = this.atom();
    for (let t = this.peek(); t && t.type === "op" && PREC[t.value] > min; t = this.peek()) {
      this.next();
      const right = this.expr(t.value === "^" ? PREC[t.value] - 1 : PREC[t.value]);
      left = { kind: "bin", op: t.value, left, right };
    }
    return left;
  }
  private atom(): Expr {
    const t = this.next();
    switch (t.type) {
      case "num": return { kind: "num", value: parseFloat(t.value) };
      case "id": return { kind: "var", name: t.value };
      case "lparen": { const e = this.expr(0); this.next(); return e; }
      case "op": if (t.value === "-") return { kind: "neg", expr: this.atom() };
      default: throw new ParseError(`no esperaba ${t.value}`, t.pos);
    }
  }
}
function evaluate(e: Expr, env: Record<string, number> = {}): number {
  switch (e.kind) {
    case "num": return e.value;
    case "var": if (!(e.name in env)) throw new ReferenceError(e.name); return env[e.name];
    case "neg": return -evaluate(e.expr, env);
    case "bin": {
      const [l, r] = [evaluate(e.left, env), evaluate(e.right, env)];
      const ops: Record<string, () => number> = { "+": () => l + r, "-": () => l - r, "*": () => l * r, "/": () => l / r, "^": () => l ** r };
      return ops[e.op]();
    }
  }
}
for (const src of ["1 + 2 * 3", "(1 + x) ^ 2 ^ 1", "-4 / 2", "2 +", "y", "1 2"]) {
  try { console.log(src, "=", evaluate(Parser.parse(src), { x: 4 })); }
  catch (e) { if (e instanceof ParseError) console.log(e.name, e.message, e.pos); else if (e instanceof Error) console.log(e.name, e.message); }
}
