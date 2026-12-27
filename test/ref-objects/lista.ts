class Node2 { value: number; next: Node2 | undefined = undefined; constructor(value: number) { this.value = value; } }
class LinkedList {
  head: Node2 | undefined = undefined; tail: Node2 | undefined = undefined; size: number = 0;
  add(v: number): LinkedList { const n = new Node2(v); if (this.tail === undefined) { this.head = n; this.tail = n; } else { this.tail.next = n; this.tail = n; } this.size++; return this; }
  reverse(): void { let prev: Node2 | undefined = undefined; let cur = this.head; this.tail = this.head; while (cur !== undefined) { const next = cur.next; cur.next = prev; prev = cur; cur = next; } this.head = prev; }
  toArray(): number[] { const out: number[] = []; let c = this.head; while (c) { out.push(c.value); c = c.next; } return out; }
}
const l = new LinkedList(); l.add(1).add(2).add(3); console.log(l.toArray().join(" "), l.size);
l.reverse(); console.log(l.toArray().join(" ")); l.add(9); console.log(l.toArray().join(" "));
if (l.head !== undefined && l.head.next !== undefined) { l.head.next.value = 77; } console.log(l.toArray().join(" "));
