const n: i64 = 2000000;
let arr: i64[] = [];
for (let i: i64 = 0; i < n; i = i + 1) { arr.push(i); }
let total: i64 = 0;
for (let r: i64 = 0; r < 20; r = r + 1) {
  const evens: i64[] = arr.filter((v: i64): boolean => v % 2 == 0);
  const sq: i64[] = evens.map((v: i64): i64 => v % 1000 * 3);
  total = total + sq.reduce<i64>((acc: i64, v: i64): i64 => acc + v, 0);
}
print(total);
