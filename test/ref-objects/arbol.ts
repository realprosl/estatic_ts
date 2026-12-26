class Tree { name: string; parent: Tree | undefined = undefined; children: Tree[] = [];
  constructor(name: string) { this.name = name; }
  add(c: Tree): Tree { c.parent = this; this.children.push(c); return this; }
  path(): string { return this.parent === undefined ? this.name : this.parent.path() + "/" + this.name; }
  count(): number { let n = 1; for (const c of this.children) n += c.count(); return n; }
  remove(): void { const p = this.parent; if (p === undefined) return; const i = p.children.indexOf(this); p.children.splice(i, 1); this.parent = undefined; }
}
const root = new Tree("raiz"); const x = new Tree("x"); const y = new Tree("y"); const z = new Tree("z");
root.add(x).add(y); x.add(z); console.log(z.path(), root.count());
z.name = "zeta"; console.log(z.path()); x.name = "equis"; console.log(z.path());
x.remove(); console.log(root.count(), root.children.length, z.path()); y.add(x); console.log(z.path(), root.count());
let top: Tree = z; while (top.parent !== undefined) top = top.parent; console.log(top === root, top.name);
