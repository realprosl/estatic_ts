const n: i64 = 20000000;
let composite: boolean[] = [];
for (let i: i64 = 0; i <= n; i = i + 1) { composite.push(false); }
let count: i64 = 0;
for (let i: i64 = 2; i <= n; i = i + 1) {
  if (composite[i] == false) {
    count = count + 1;
    for (let j: i64 = i * i; j <= n; j = j + i) { composite[j] = true; }
  }
}
print(count);
