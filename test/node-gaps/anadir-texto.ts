let s = "a"; s += 3; const o = { numero: 4.5, t: "x" }; s += o.numero; s += true; s += o.t; s += o.numero > 3 ? "si" : "no";
class C { t: string = ""; n: number = 1; } const c = new C(); c.t += c.n; c.t += 1 + 2; const l: string[] = ["a"]; l[0] += 1;
enum E { A = 5 } s += E.A; s += "b" + 1; s += 1e21; s += -0; const lit: "p" | "q" = s.length > 2 ? "p" : "q"; s += lit; s += `${1}t`;
for (let i = 0; i < 3; i++) s += i; let u: string | undefined = "z"; if (s.length > 1) s += u ?? "";
let k = 0; const f = (): number => { s += "!"; return ++k; }; s += f(); console.log(s, c.t, l);
