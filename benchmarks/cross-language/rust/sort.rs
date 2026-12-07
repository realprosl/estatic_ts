fn main() { let n: i64 = 3000000; let mut a: Vec<i64> = Vec::new(); let mut x: i64 = 12345; for _ in 0..n { x = (x * 1103515245 + 12345) % 2147483648; a.push(x); }
 a.sort_by(|p, q| p.cmp(q)); let mut ch: i64 = 0; let mut i = 0; while i < n { ch = (ch * 31 + a[i as usize]) % 1000000007; i += 1000; } println!("{} {} {}", a[0], a[(n-1) as usize], ch); }
