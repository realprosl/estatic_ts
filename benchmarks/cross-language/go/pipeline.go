package main
import "fmt"
func main() { const n = 2000000; arr := []int64{}; for i := int64(0); i < n; i++ { arr = append(arr, i) }; var total int64
 for r := 0; r < 20; r++ { ev := []int64{}; for _, v := range arr { if v%2 == 0 { ev = append(ev, v) } }; sq := []int64{}; for _, v := range ev { sq = append(sq, v%1000*3) }; var acc int64; for _, v := range sq { acc += v }; total += acc }
 fmt.Println(total) }
