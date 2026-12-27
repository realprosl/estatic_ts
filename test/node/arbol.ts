type Comparator<T> = (a: T, b: T) => number;
class TreeNode<T> {
  left: TreeNode<T> | null = null;
  right: TreeNode<T> | null = null;
  constructor(public value: T) {}
}
export class BST<T> implements Iterable<T> {
  private root: TreeNode<T> | null = null;
  private _size = 0;
  constructor(private compare: Comparator<T> = (a, b) => (a < b ? -1 : a > b ? 1 : 0)) {}
  static from<U>(items: Iterable<U>, cmp?: Comparator<U>): BST<U> {
    const t = new BST<U>(cmp);
    for (const i of items) t.insert(i);
    return t;
  }
  get size(): number { return this._size; }
  insert(value: T): boolean {
    if (!this.root) { this.root = new TreeNode(value); this._size++; return true; }
    let node = this.root;
    while (true) {
      const c = this.compare(value, node.value);
      if (c === 0) return false;
      const side = c < 0 ? "left" : "right";
      const child = node[side];
      if (!child) { node[side] = new TreeNode(value); this._size += 1; return true; }
      node = child;
    }
  }
  has(value: T): boolean {
    let n = this.root;
    while (n !== null) {
      const c = this.compare(value, n.value);
      if (c === 0) return true;
      n = c < 0 ? n.left : n.right;
    }
    return false;
  }
  height(node: TreeNode<T> | null = this.root): number { return node ? 1 + Math.max(this.height(node.left), this.height(node.right)) : 0; }
  *inOrder(node = this.root): Generator<T> {
    if (!node) return;
    yield* this.inOrder(node.left);
    yield node.value;
    yield* this.inOrder(node.right);
  }
  [Symbol.iterator](): Iterator<T> { return this.inOrder(); }
}
const t = BST.from([5, 2, 8, 1, 9, 3, 5]);
console.log(t.size, t.height(), t.has(3), t.has(4), [...t]);
let sum = 0;
for (const v of t) { if (v > 8) break; sum += v; }
console.log(sum, Array.from(t, (x) => x * 2), Math.max(...t), new Set(t).size);
const words = BST.from(["pera", "uva", "kiwi"], (a, b) => a.length - b.length || a.localeCompare(b));
console.log([...words].join(" "));
const [first, second] = words;
console.log(first, second);
