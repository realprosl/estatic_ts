let w = 0; do { w++; } while (w < 2); console.log(w);
let n = 0; do { n++; if (n === 2) continue; if (n > 4) break; console.log("n", n); } while (n < 10);
do n--; while (n > 0); console.log(n);
function digitos(x: number): number { let k = 0; do { x = Math.floor(x / 10); k++; } while (x > 0); return k; } console.log(digitos(0), digitos(1234));
for (let i = 0; i < 2; i++) { let j = 0; do { let t = i * 10 + j; console.log(t); j++; } while (j < 2); }
