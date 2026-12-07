fn main() { let (mut best, mut best_len): (i64, i64) = (0, 0); let mut s: i64 = 1; while s < 3000000 { let mut n = s; let mut len: i64 = 1;
 while n != 1 { if n % 2 == 0 { n /= 2; } else { n = 3 * n + 1; } len += 1; } if len > best_len { best_len = len; best = s; } s += 1; }
 println!("{} {}", best, best_len); }
