interface Opts { nombre: string; n?: number; tags?: string[]; }
function crea(o: Opts, extra: number[] = [1]): Opts { extra.push(2); if (o.n === undefined) o.n = extra.length; return o; }
const o: Opts = { nombre: "a" }; const r = crea(o); console.log(o.n, r === o); crea({ nombre: "b" }); const ex = [5]; crea({ nombre: "c" }, ex); console.log(ex.length);
const { nombre, tags = ["def"] } = o; console.log(nombre, tags.length); const [p0, ...resto] = [1, 2, 3]; console.log(p0, resto.length);
class Pt { x: number = 1; y: number = 2; } const pt = new Pt(); const { x, y } = pt; pt.x = 9; console.log(x, y); function mueve({ x, y }: Pt): number { return x + y; } console.log(mueve(pt));
class Cnt { static total: number = 0; static todos: Cnt[] = []; private id: number; constructor() { Cnt.total++; this.id = Cnt.total; Cnt.todos.push(this); } getId(): number { return this.id; } } const k1 = new Cnt(); new Cnt(); console.log(Cnt.total, Cnt.todos[0] === k1, Cnt.todos[1].getId());
