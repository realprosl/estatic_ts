package main
import ("fmt";"sort")
func main() { const n = 3000000; a := []int64{}; var x int64 = 12345; for i := 0; i < n; i++ { x = (x*1103515245 + 12345) % 2147483648; a = append(a, x) }
 sort.Slice(a, func(i, j int) bool { return a[i] < a[j] }); var ch int64; for i := 0; i < n; i += 1000 { ch = (ch*31 + a[i]) % 1000000007 }; fmt.Println(a[0], a[n-1], ch) }
