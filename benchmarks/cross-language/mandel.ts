const size: f64 = 1200.0;
const maxIter: i64 = 200;
let inside: i64 = 0;
for (let py: f64 = 0.0; py < size; py = py + 1.0) {
  for (let px: f64 = 0.0; px < size; px = px + 1.0) {
    const cr: f64 = 3.0 * px / size - 2.0;
    const ci: f64 = 2.0 * py / size - 1.0;
    let zr: f64 = 0.0;
    let zi: f64 = 0.0;
    let k: i64 = 0;
    while (k < maxIter && zr * zr + zi * zi <= 4.0) {
      const t: f64 = zr * zr - zi * zi + cr;
      zi = 2.0 * zr * zi + ci;
      zr = t;
      k = k + 1;
    }
    if (k == maxIter) { inside = inside + 1; }
  }
}
print(inside);
