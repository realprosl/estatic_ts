class Point { x: i64; y: i64; }
const n: i64 = 3000000;
let pts: Point[] = [];
for (let i: i64 = 0; i < n; i = i + 1) { pts.push(new Point(i, i * 2)); }
let sum: i64 = 0;
for (let r: i64 = 0; r < 5; r = r + 1) { for (let i: i64 = 0; i < n; i = i + 1) { sum = sum + pts[i].x + pts[i].y; } }
print(sum);
