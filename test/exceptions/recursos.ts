// Recursos (ptr, rc) dentro de un try: compiler/driver/exceptions.test.ts lo ejecuta con ASan.
class Box { n: number; constructor(n: number) { this.n = n; } }
function use(b: ptr<Box>): number { if (b.n > 5) throw new Error("grande " + b.n); return b.n; }
function own(n: number): number {
  try { let a: ptr<Box> = new Box(n); let b: ptr<Box> = new Box(n + 1); const r = use(move(a)); return r + b.n; }
  catch (e) { console.log(e.message); return -1; }
}
console.log(own(1), own(9));
function ret(n: number): ptr<Box> { try { let a: ptr<Box> = new Box(n); if (n > 5) throw new Error("no"); return move(a); } catch (e) { return new Box(0); } finally { console.log("fin"); } }
console.log(ret(1).n, ret(9).n);
function take2(a: ptr<Box>, b: number): number { return a.n + b; }
function bad(): number { throw new Error("arg"); }
function args(): number { try { return take2(new Box(1), bad()); } catch (e) { return 7; } }
for (let i = 0; i < 3; i++) console.log(args());
function shared(): number { const r: rc<Box> = new Box(4); try { const q = r; q.n = 5; bad(); } catch { } return r.n; }
console.log(shared());
function drop(n: number): ptr<Box> { while (true) { try { return new Box(n); } finally { if (n < 3) { n++; continue; } } } }
console.log(drop(0).n);
