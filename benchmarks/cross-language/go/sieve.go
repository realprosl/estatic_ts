package main
import "fmt"
func main() { const n int64 = 20000000; c := []bool{}; for i := int64(0); i <= n; i++ { c = append(c, false) }
 var count int64; for i := int64(2); i <= n; i++ { if !c[i] { count++; for j := i * i; j <= n; j += i { c[j] = true } } }
 fmt.Println(count) }
