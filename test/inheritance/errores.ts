// class X extends Error.
class NotFound extends Error { }
class HttpError extends Error {
  readonly status: number; readonly detail?: string;
  constructor(status: number, message: string, detail?: string) { const text = `${status} ${message}`; super(text); this.name = "HttpError"; this.status = status; this.detail = detail; }
}
class Wrapped extends Error {
  override name = "Wrapped"; code = 7;
  constructor(message = "por defecto", options?: { cause?: Error }) { super(message, options); }
}
class Custom extends Error { constructor(readonly id: number, options: ErrorOptions = {}) { super("custom " + id, options); } override toString(): string { return "<" + this.id + ">"; } }
function go(n: number): number {
  if (n == 0) throw new NotFound("no está"); if (n == 1) throw new HttpError(404, "Not Found", "x"); if (n == 2) throw new Wrapped("por defecto", { cause: new NotFound("base") });
  if (n == 3) throw new Custom(5); if (n == 4) throw new RangeError("r"); if (n == 5) throw new NotFound(); return n;
}
for (let i = 0; i < 7; i++) {
  try { console.log("ok", go(i)); }
  catch (e) {
    if (e instanceof HttpError) { console.log("http", e.status, e.detail ?? "-", e.message, e.name, e.toString()); }
    else if (e instanceof Wrapped) { console.log(e.name, e.message, e.code, e.cause === undefined ? "" : e.cause.message); }
    else if (e instanceof Custom) { console.log(e.id, e.toString(), e.message); }
    else if (e instanceof Error) { console.log(e.name, e.message, e instanceof NotFound, e.toString()); }
  }
}
const kept: Error[] = [new NotFound("a"), new HttpError(1, "b"), new TypeError("c")]; for (const k of kept) console.log(k.message, k instanceof Error, k instanceof HttpError);
const direct = new HttpError(500, "roto"); console.log(direct instanceof Error, direct.status, direct.message);
