let s: string = "";
for (let i: i64 = 0; i < 2000000; i = i + 1) { s = s + "ab"; }
let spaces: i64 = 0;
for (let i: i64 = 0; i < s.length; i = i + 1) { if (s.charCodeAt(i) == 97) { spaces = spaces + 1; } }
print(s.length, spaces);
