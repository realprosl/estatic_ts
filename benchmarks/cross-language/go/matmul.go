package main
import "fmt"
func main() { const n = 400; a := []float64{}; b := []float64{}; c := []float64{}; for i := 0; i < n*n; i++ { a = append(a, float64(i%7)); b = append(b, float64(i%5)); c = append(c, 0) }
 for i := 0; i < n; i++ { for k := 0; k < n; k++ { aik := a[i*n+k]; for j := 0; j < n; j++ { c[i*n+j] = c[i*n+j] + aik*b[k*n+j] } } }
 tr := 0.0; for i := 0; i < n; i++ { tr += c[i*n+i] }; fmt.Printf("%.0f\n", tr) }
