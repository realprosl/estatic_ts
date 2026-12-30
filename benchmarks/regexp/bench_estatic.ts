// Benchmark del motor regex 100 % en Estatic:
// compara RegExp (PikeVM + prefiltro), @comptime (staticRegex) y @etsgen (defineRegex AOT).
import RegExp, { compileRegex, staticRegex, defineRegex, CompiledRegex } from "estatic:regexp";
import { performance } from "estatic:perf";
function now(): number { return performance.now(); }

// ── Patrones AOT generados en compilación (@etsgen) ──────────────────────────
defineRegex("Email", "^[^@\\s]+@[^@\\s]+\\.\\w+$");
defineRegex("Fecha", "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})", "g");
defineRegex("Keyword", "function\\s+(\\w+)", "g");

// ── Patrón precompilado en compilación (@comptime) ───────────────────────────
const compEmail: CompiledRegex = compileRegex("^[^@\\s]+@[^@\\s]+\\.\\w+$");

const emails: string[] = [
  "alice.smith@example.com",
  "not-an-email",
  "bob+tag@sub.domain.org",
  "bad space@domain.com",
  "user123@company.es",
  "@missing.local",
  "ok_user@service.io",
  "missing-dot@localhost",
];

// 1A. Email 100k — RegExp (PikeVM)
{
  const re: RegExp = /^[^@\s]+@[^@\s]+\.\w+$/;
  const t0: number = now();
  let hits: i64 = 0;
  for (let i: i32 = 0; i < 100000; i = i + 1) {
    if (re.test(emails[i & 7])) hits = hits + 1;
  }
  const t1: number = now();
  console.log(`pike_email_100k: ${(t1 - t0).toFixed(2)} ms (hits=${hits})`);
}

// 1B. Email 100k — @comptime staticRegex
{
  const re: RegExp = staticRegex(compEmail);
  const t0: number = now();
  let hits: i64 = 0;
  for (let i: i32 = 0; i < 100000; i = i + 1) {
    if (re.test(emails[i & 7])) hits = hits + 1;
  }
  const t1: number = now();
  console.log(`comptime_email_100k: ${(t1 - t0).toFixed(2)} ms (hits=${hits})`);
}

// 1C. Email 100k — @etsgen defineRegex AOT
{
  const t0: number = now();
  let hits: i64 = 0;
  for (let i: i32 = 0; i < 100000; i = i + 1) {
    if (testEmail(emails[i & 7])) hits = hits + 1;
  }
  const t1: number = now();
  console.log(`aot_email_100k: ${(t1 - t0).toFixed(2)} ms (hits=${hits})`);
}

// 2. Extracción de fechas (25 000 matches)
let logText: string = "";
for (let i: i32 = 0; i < 500; i = i + 1) {
  const day: i32 = (i % 28) + 1;
  logText = logText + `[INFO] evento #${i} fecha=2026-12-${day < 10 ? "0" : ""}${day} ok\n`;
}

// 2A. Fechas — RegExp (Linear Fast-Path + prefiltro)
{
  const re: RegExp = /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/g;
  const t0: number = now();
  let count: i64 = 0;
  for (let r: i32 = 0; r < 50; r = r + 1) {
    for (const m of logText.matchAll(re)) {
      count = count + i64(m[1].length + m[2].length + m[3].length);
    }
  }
  const t1: number = now();
  console.log(`pike_dates_25k: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

// 2B. Fechas — @etsgen defineRegex AOT (streaming zero-copy execFechaRef con campos tipados .year/.month/.day)
{
  const t0: number = now();
  let count: i64 = 0;
  const zero: i32 = 0;
  const one: i32 = 1;
  for (let r: i32 = 0; r < 50; r = r + 1) {
    let pos: i32 = zero;
    while (true) {
      const m: FechaMatch = execFechaRef(constRef(logText), pos);
      if (!m.matched) break;
      count = count + i64(m.year.length + m.month.length + m.day.length);
      pos = m.end == m.index ? (m.end + one) : m.end;
    }
  }
  const t1: number = now();
  console.log(`aot_dates_25k: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

// 3. Búsqueda de prefijo literal: function\s+(\w+)
let srcText: string = "";
for (let i: i32 = 0; i < 1200; i = i + 1) {
  srcText = srcText + `const value_${i} = 42; // comentario de relleno suficientemente largo para simular codigo\n`;
  if (i % 10 == 0) srcText = srcText + `export function handler_${i}(arg: string) { return arg; }\n`;
}

// 3A. Keyword — RegExp (Linear Fast-Path + prefiltro literal)
{
  const re: RegExp = /function\s+(\w+)/g;
  const t0: number = now();
  let count: i64 = 0;
  for (let r: i32 = 0; r < 30; r = r + 1) {
    for (const m of srcText.matchAll(re)) {
      count = count + i64(m[1].length);
    }
  }
  const t1: number = now();
  console.log(`pike_keyword_scan: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

// 3B. Keyword — @etsgen defineRegex AOT (streaming zero-copy execKeywordRef)
{
  const t0: number = now();
  let count: i64 = 0;
  const zero: i32 = 0;
  const one: i32 = 1;
  for (let r: i32 = 0; r < 30; r = r + 1) {
    let pos: i32 = zero;
    while (true) {
      const m: KeywordMatch = execKeywordRef(constRef(srcText), pos);
      if (!m.matched) break;
      count = count + i64(m.groups[1].length);
      pos = m.end == m.index ? (m.end + one) : m.end;
    }
  }
  const t1: number = now();
  console.log(`aot_keyword_scan: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

// 4. Reemplazo global literal: /error/g -> "WARN"
let repText: string = "";
for (let i: i32 = 0; i < 1500; i = i + 1) {
  repText = repText + `line ${i}: status ok; error code 500; retrying...\n`;
}
{
  const re: RegExp = /error/g;
  const t0: number = now();
  let totalLen: i64 = 0;
  for (let r: i32 = 0; r < 30; r = r + 1) {
    totalLen = totalLen + i64(repText.replace(re, "WARN").length);
  }
  const t1: number = now();
  console.log(`pike_literal_replace: ${(t1 - t0).toFixed(2)} ms (check=${totalLen})`);
}

// 5. ReDoS: /(a+)+b/ sobre "a"*22 + "c" (y además "a"*100 + "c"!)
{
  const evil22: string = "a".repeat(22) + "c";
  const re: RegExp = /(a+)+b/;
  const t0: number = now();
  const m: boolean = re.test(evil22);
  const t1: number = now();
  console.log(`pike_redos_22: ${(t1 - t0).toFixed(2)} ms (matched=${m ? 1 : 0})`);

  const evil100: string = "a".repeat(100) + "c";
  const t2: number = now();
  const m2: boolean = re.test(evil100);
  const t3: number = now();
  console.log(`pike_redos_100: ${(t3 - t2).toFixed(2)} ms (matched=${m2 ? 1 : 0})`);
}
