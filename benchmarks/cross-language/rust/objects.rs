struct Point { x: i64, y: i64 }
fn main() { let n: i64 = 3000000; let mut p: Vec<Box<Point>> = Vec::new(); for i in 0..n { p.push(Box::new(Point { x: i, y: i * 2 })); }
 let mut sum: i64 = 0; for _ in 0..5 { for i in 0..n as usize { sum += p[i].x + p[i].y; } } println!("{}", sum); }
