// Cadena de cortes: primero undefined, luego null.
function largo(x: string | null | undefined): number { if (x === undefined) return -1; if (x === null) return -2; return x.length; } console.log(largo("abc"), largo(null), largo(undefined));
function ambos(x: string | null | undefined): string { if (x !== null && x !== undefined) return x.toUpperCase(); return x === null ? "N" : "U"; } console.log(ambos("a"), ambos(null), ambos(undefined));
function flojo(x: string | null | undefined): string { if (x != null) return x.toUpperCase(); return "nada"; } console.log(flojo("a"), flojo(null), flojo(undefined));
class N<T> { sig: rc<N<T>> | null = null; constructor(public v: T) {} }
class L<T> { cabeza: rc<N<T>> | null = null; n = 0; push(v: T): void { const n: rc<N<T>> = new N(v); n.sig = this.cabeza; this.cabeza = n; this.n++; } *todos(): Generator<T> { let c = this.cabeza; while (c !== null) { yield c.v; c = c.sig; } } busca(f: (v: T) => boolean): T | null { for (const v of this.todos()) if (f(v)) return v; return null; } }
const l = new L<string>(); l.push("uno"); l.push("dos"); console.log([...l.todos()], l.busca((v) => v.startsWith("u")), l.busca((v) => v === "z"), l.n); const it = l.todos(); console.log(it.next().value, it.next().value, it.next().done);
const o: { a: number | null; b?: number } = { a: null }; const { a, b } = o; console.log(a, b); const xs = [1, 2, 3].map((x) => (x > 1 ? x : null)); console.log(xs);
