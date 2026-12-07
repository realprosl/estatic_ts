let best: i64 = 0;
let bestLen: i64 = 0;
for (let start: i64 = 1; start < 3000000; start = start + 1) {
  let n: i64 = start;
  let len: i64 = 1;
  while (n != 1) {
    if (n % 2 == 0) { n = n / 2; } else { n = 3 * n + 1; }
    len = len + 1;
  }
  if (len > bestLen) { bestLen = len; best = start; }
}
print(best, bestLen);
