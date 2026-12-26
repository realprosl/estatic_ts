class MiError extends Error { codigo: number; constructor(m: string, c: number) { super(m); this.codigo = c; } }
class Caja { v: number = 0; } const caja = new Caja();
function falla(c: Caja): void { c.v = 1; throw new MiError("mal", 7); }
try { falla(caja); } catch (e) { if (e instanceof MiError) { console.log(e.message, e.codigo); e.codigo = 8; console.log(e.codigo); } } finally { caja.v++; } console.log(caja.v);
