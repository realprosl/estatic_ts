const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;
type Weekday = (typeof WEEKDAYS)[number];
interface Booking { readonly start: Date; readonly end: Date; guest: string }
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const fmt = (d: Date) => d.toISOString().slice(0, 10);
function addDays(d: Date, n: number): Date { const r = new Date(d); r.setUTCDate(r.getUTCDate() + n); return r; }
function weekday(d: Date): Weekday { return WEEKDAYS[d.getUTCDay()]; }
function diffDays(a: Date, b: Date) { return Math.round((b.getTime() - a.getTime()) / DAY); }
function overlaps(a: Booking, b: Booking) { return a.start < b.end && b.start < a.end; }
class Calendar {
  private bookings: Booking[] = [];
  book(b: Booking): boolean {
    if (this.bookings.some((x) => overlaps(x, b))) return false;
    this.bookings = [...this.bookings, b].sort((x, y) => +x.start - +y.start);
    return true;
  }
  *free(from: Date, to: Date): IterableIterator<[string, string]> {
    let cur = from;
    for (const { start, end } of this.bookings) {
      if (cur < start) yield [fmt(cur), fmt(start)];
      cur = end;
    }
    if (cur < to) yield [fmt(cur), fmt(to)];
  }
}
const cal = new Calendar();
console.log(cal.book({ start: utc(2024, 2, 27), end: utc(2024, 3, 2), guest: "Ana" }));
console.log(cal.book({ start: utc(2024, 3, 1), end: utc(2024, 3, 4), guest: "Luis" }));
console.log(cal.book({ start: utc(2024, 2, 1), end: utc(2024, 2, 5), guest: "Eva" }));
for (const [a, b] of cal.free(utc(2024, 1, 30), utc(2024, 3, 10))) console.log(a, "->", b);
const d = utc(2024, 2, 28);
console.log(fmt(addDays(d, 2)), weekday(d), diffDays(d, utc(2025, 1, 1)), d.getUTCFullYear(), d.toJSON());
console.log(JSON.stringify({ d, n: null }), new Date("2024-05-06T07:08:09Z").getTime(), isNaN(new Date("nada").getTime()));
const byMonth = new Map<string, number>();
for (let x = utc(2024, 1, 1); x < utc(2024, 4, 1); x = addDays(x, 1)) { const k = fmt(x).slice(0, 7); byMonth.set(k, (byMonth.get(k) ?? 0) + 1); }
console.log(Object.fromEntries(byMonth), [...byMonth]);
