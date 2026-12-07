package main
import "fmt"
type Point struct{ x, y int64 }
func main() { const n = 3000000; p := []*Point{}; for i := int64(0); i < n; i++ { p = append(p, &Point{i, i * 2}) }
 var sum int64; for r := 0; r < 5; r++ { for i := 0; i < n; i++ { sum += p[i].x + p[i].y } }; fmt.Println(sum) }
