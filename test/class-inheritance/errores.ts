class AppError extends Error {
  readonly code: number = 1;
  constructor(message: string, readonly where: string = "app") { super(message); this.name = "AppError"; }
  describe(): string { return `${this.name}(${this.code}) ${this.message} @${this.where}`; }
}
class HttpError extends AppError {
  constructor(readonly status: number, message: string) { super("HTTP " + message, "http"); this.name = "HttpError"; }
  describe(): string { return super.describe() + " " + this.status; }
}
class NotFound extends HttpError { constructor(path: string) { super(404, "no existe " + path); this.name = "NotFound"; } }
class Plain extends AppError {}
function fail(n: number): number {
  if (n == 0) throw new NotFound("/x"); if (n == 1) throw new HttpError(500, "roto"); if (n == 2) throw new AppError("general"); if (n == 3) throw new Plain("plana", "p"); if (n == 4) throw new Error("normal"); return n;
}
for (let i = 0; i < 6; i++) {
  try { console.log("ok", fail(i)); }
  catch (e) {
    if (e instanceof NotFound) console.log("nf", e.status, e.describe());
    else if (e instanceof HttpError) console.log("http", e.status, e.message);
    else if (e instanceof AppError) console.log("app", e.describe());
    else if (e instanceof Error) console.log("error", e.name, e.message, e.toString());
  } finally { console.log("fin", i); }
}
const errors: AppError[] = [new NotFound("a"), new Plain("b")]; for (const e of errors) console.log(e.toString(), e instanceof HttpError, e instanceof Error);
class Job { run(): void { throw new AppError("job"); } } class Safe extends Job { run(): void { try { super.run(); } catch (e) { console.log("safe", e instanceof AppError); throw new HttpError(503, "tapado"); } } }
const jobs: Job[] = [new Job(), new Safe()]; for (const j of jobs) try { j.run(); } catch (e) { console.log(e instanceof HttpError, e.toString()); }
class Boom extends Job { constructor(n: number) { super(); if (n > 1) throw new Plain("en el constructor"); } }
try { new Boom(1); new Boom(2); } catch (e) { console.log(e.toString()); }
