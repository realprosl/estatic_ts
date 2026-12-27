class Graph<T> {
  private edges = new Map<T, Set<T>>();
  connect(a: T, b: T) { for (const [x, y] of [[a, b], [b, a]]) { if (!this.edges.has(x)) this.edges.set(x, new Set()); this.edges.get(x)!.add(y); } return this; }
  path(from: T, to: T) {
    const prev = new Map<T, T | undefined>([[from, undefined]]); const queue = [from];
    while (queue.length) { const n = queue.shift()!; if (n === to) break; for (const m of this.edges.get(n) ?? []) if (!prev.has(m)) { prev.set(m, n); queue.push(m); } }
    if (!prev.has(to)) return null;
    const out: T[] = []; let at: T | undefined = to; while (at !== undefined) { out.unshift(at); at = prev.get(at); } return out;
  }
}
const g = new Graph<string>().connect("a", "b").connect("b", "c").connect("c", "d").connect("a", "d");
console.log(g.path("a", "c")); console.log(g.path("a", "z")); console.log(g.path("d", "b")?.length);
