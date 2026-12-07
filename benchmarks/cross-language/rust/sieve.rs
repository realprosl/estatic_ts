fn main() { let n: i64 = 20000000; let mut c: Vec<bool> = Vec::new(); for _ in 0..=n { c.push(false); }
 let mut count: i64 = 0; let mut i: i64 = 2; while i <= n { if !c[i as usize] { count += 1; let mut j = i * i; while j <= n { c[j as usize] = true; j += i; } } i += 1; }
 println!("{}", count); }
