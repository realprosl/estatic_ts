fn main() { let n: i64 = 2000000; let arr: Vec<i64> = (0..n).collect(); let mut total: i64 = 0;
 for _ in 0..20 { let ev: Vec<i64> = arr.iter().cloned().filter(|v| v % 2 == 0).collect(); let sq: Vec<i64> = ev.iter().map(|v| v % 1000 * 3).collect(); total += sq.iter().fold(0i64, |a, v| a + v); } println!("{}", total); }
