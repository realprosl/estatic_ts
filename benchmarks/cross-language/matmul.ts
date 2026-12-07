const n: i64 = 400;
let a: f64[] = []; let b: f64[] = []; let c: f64[] = [];
for (let i: i64 = 0; i < n * n; i = i + 1) { a.push((i % 7) * 1.0); b.push((i % 5) * 1.0); c.push(0.0); }
for (let i: i64 = 0; i < n; i = i + 1) {
  for (let k: i64 = 0; k < n; k = k + 1) {
    const aik: f64 = a[i * n + k];
    for (let j: i64 = 0; j < n; j = j + 1) { c[i * n + j] = c[i * n + j] + aik * b[k * n + j]; }
  }
}
let tr: f64 = 0.0;
for (let i: i64 = 0; i < n; i = i + 1) { tr = tr + c[i * n + i]; }
print(tr);
