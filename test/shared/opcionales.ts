// Campos opcionales que alguna clase no tiene.
interface Point { x: number; next?: rc<Point>; }
class Pixel { x: number = 1; }
const px: rc<Pixel> = new Pixel(); const q: rc<Point> = { x: 5 }; q.next = px;
if (q.next !== undefined) q.next.x = 3; console.log(px.x);
if (q.next !== undefined) { console.log(q.next.x); }
const r: rc<Point> = px; r.x = 8; console.log(px.x);
interface Text { body: string; extra?: string; n?: number; } class Page { body: string = "p"; size: number = 1; n: number | undefined = 1; }
const pg: rc<Page> = new Page(); const tx: rc<Text> = pg; const own: rc<Text> = { body: "o", extra: "e" }; own.extra = "z"; tx.body += "!"; tx.body = tx.body + "?"; own.extra = (own.extra ?? "") + "w"; tx.n = 4; tx.n = (tx.n ?? 0) + 1; console.log(pg.body, pg.n ?? 0, own.extra ?? "", own.n ?? -1);
function set(t: rc<Text>, v: string | undefined): void { t.extra = v; t.n = undefined; } set(own, undefined); set(own, "q"); console.log(own.extra ?? "nada", own.n ?? -1);
