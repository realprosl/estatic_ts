class Node1 { value: number; next: rc<Node1> | undefined = undefined; constructor(v: number) { this.value = v; } }
const a: rc<Node1> = new Node1(1); const b: rc<Node1> = new Node1(2); a.next = b; console.log(a); b.next = a; console.log(a); const list: rc<Node1>[] = [b]; console.log(list);
type U = string | number; const us: U[] = ["a", 1]; console.log(us[0]);
