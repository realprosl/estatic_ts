use std::collections::HashMap;
fn main() { let mut m: HashMap<String,i64> = HashMap::new(); let n: i64 = 1000000; for i in 0..n { m.insert(format!("k{}", i), i); }
 let mut sum: i64 = 0; for i in 0..n { sum += *m.get(&format!("k{}", i)).unwrap_or(&0); } println!("{} {}", m.len(), sum); }
