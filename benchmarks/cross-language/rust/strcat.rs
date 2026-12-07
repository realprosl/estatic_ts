fn main() { let mut s = String::new(); for _ in 0..2000000 { s = s + "ab"; } let c = s.bytes().filter(|&b| b == 97).count(); println!("{} {}", s.len(), c); }
