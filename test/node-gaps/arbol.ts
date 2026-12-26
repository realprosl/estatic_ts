class Node<T> { left: rc<Node<T>> | null = null; right: rc<Node<T>> | null = null; constructor(public value: T) {} }
class Tree<T> {
  root: rc<Node<T>> | null = null;
  insert(value: T): void {
    const node: rc<Node<T>> = new Node(value); if (!this.root) { this.root = node; return; }
    let cur = this.root; while (true) { if (value < cur.value) { if (!cur.left) { cur.left = node; return; } cur = cur.left; } else { if (!cur.right) { cur.right = node; return; } cur = cur.right; } }
  }
  *walk(node: rc<Node<T>> | null = this.root): Generator<T> { if (node) { yield* this.walk(node.left); yield node.value; yield* this.walk(node.right); } }
}
const t = new Tree<number>(); [5, 2, 8, 1].forEach((v) => t.insert(v)); console.log([...t.walk()].join(" "));
