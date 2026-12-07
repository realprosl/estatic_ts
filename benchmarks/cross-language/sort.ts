const n: i64 = 3000000;
let a: i64[] = [];
let x: i64 = 12345;
for (let i: i64 = 0; i < n; i = i + 1) { x = (x * 1103515245 + 12345) % 2147483648; a.push(x); }
a.sort((p: i64, q: i64): number => { if (p < q) return -1; if (p > q) return 1; return 0; });
let check: i64 = 0;
for (let i: i64 = 0; i < n; i = i + 1000) { check = (check * 31 + a[i]) % 1000000007; }
print(a[0], a[n - 1], check);
