let m: Map<string, i64> = new Map<string, i64>();
const n: i64 = 1000000;
for (let i: i64 = 0; i < n; i = i + 1) { m.set("k" + numberToString(i), i); }
let sum: i64 = 0;
for (let i: i64 = 0; i < n; i = i + 1) { sum = sum + (m.get("k" + numberToString(i)) ?? 0); }
print(m.size(), sum);
