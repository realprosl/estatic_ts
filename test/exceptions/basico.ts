// Se compila con --exceptions y se compara con lo que imprime Node (compiler/driver/exceptions.test.ts).
function risky(n: number): number { if (n > 2) throw new RangeError("grande " + n); return n * 2; }
function f(n: number): string {
  try { const v = risky(n); return "ok " + v; } catch (e) { return e.name + "/" + e.message; }
}
console.log(f(1)); console.log(f(5));
function g(n: number): number {
  let log: string[] = [];
  for (let i = 0; i < 5; i++) {
    try { if (i == 1) continue; if (i == 3) break; log.push("i" + i); risky(i + n); log.push("fin" + i); }
    catch (e) { log.push("c" + i); }
    finally { log.push("f" + i); }
  }
  console.log(log.join(","));
  return log.length;
}
console.log(g(0)); console.log(g(2));
function h(): string {
  try { try { throw new TypeError("dentro"); } finally { console.log("fin 1"); } }
  catch (err) { console.log("cojo", err.message, err instanceof TypeError, err instanceof RangeError); throw new Error("otro"); }
  finally { console.log("fin 2"); }
}
try { h(); } catch (e: unknown) { console.log(e instanceof Error ? e.message : String(e)); }
function r(): number { try { return 1; } finally { console.log("antes de volver"); } }
console.log(r());
function over(): number { try { throw new Error("x"); } finally { return 7; } }
console.log(over());
try { console.log("top"); throw new Error("arriba"); } catch { console.log("sin variable"); }
console.log("fin");
