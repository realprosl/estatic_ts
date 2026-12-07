package main
import "fmt"
func main() { const size = 1200.0; const maxIter int64 = 200; var inside int64
 for py := 0.0; py < size; py += 1.0 { for px := 0.0; px < size; px += 1.0 { cr := 3.0*px/size - 2.0; ci := 2.0*py/size - 1.0; zr, zi := 0.0, 0.0; var k int64
  for k < maxIter && zr*zr+zi*zi <= 4.0 { t := zr*zr - zi*zi + cr; zi = 2.0*zr*zi + ci; zr = t; k++ }
  if k == maxIter { inside++ } } }
 fmt.Println(inside) }
