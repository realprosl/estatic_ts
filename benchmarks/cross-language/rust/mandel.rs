fn main() { let size = 1200.0f64; let max_iter: i64 = 200; let mut inside: i64 = 0; let mut py = 0.0f64;
 while py < size { let mut px = 0.0f64; while px < size { let cr = 3.0 * px / size - 2.0; let ci = 2.0 * py / size - 1.0; let (mut zr, mut zi) = (0.0f64, 0.0f64); let mut k: i64 = 0;
  while k < max_iter && zr * zr + zi * zi <= 4.0 { let t = zr * zr - zi * zi + cr; zi = 2.0 * zr * zi + ci; zr = t; k += 1; }
  if k == max_iter { inside += 1; } px += 1.0; } py += 1.0; }
 println!("{}", inside); }
