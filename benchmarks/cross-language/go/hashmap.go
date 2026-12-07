package main
import ("fmt";"strconv")
func main() { m := map[string]int64{}; const n = 1000000; for i := int64(0); i < n; i++ { m["k"+strconv.FormatInt(i,10)] = i }
 var sum int64; for i := int64(0); i < n; i++ { sum += m["k"+strconv.FormatInt(i,10)] }; fmt.Println(len(m), sum) }
