package main
import "fmt"
func main() { s := ""; for i := 0; i < 2000000; i++ { s = s + "ab" }; var c int64; for i := 0; i < len(s); i++ { if s[i] == 97 { c++ } }; fmt.Println(len(s), c) }
