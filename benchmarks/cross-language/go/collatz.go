package main
import "fmt"
func main() { var best, bestLen int64; for s := int64(1); s < 3000000; s++ { n := s; var l int64 = 1
 for n != 1 { if n%2 == 0 { n = n / 2 } else { n = 3*n + 1 }; l++ }; if l > bestLen { bestLen = l; best = s } }
 fmt.Println(best, bestLen) }
