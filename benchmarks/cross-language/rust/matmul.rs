fn main() { let n: usize = 400; let mut a = Vec::new(); let mut b = Vec::new(); let mut c = Vec::new(); for i in 0..n*n { a.push((i % 7) as f64); b.push((i % 5) as f64); c.push(0.0f64); }
 for i in 0..n { for k in 0..n { let aik = a[i*n+k]; for j in 0..n { c[i*n+j] = c[i*n+j] + aik * b[k*n+j]; } } }
 let mut tr = 0.0; for i in 0..n { tr += c[i*n+i]; } println!("{:.0}", tr); }
