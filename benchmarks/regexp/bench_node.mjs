// Benchmark de referencia en Node.js (V8 Irregexp).
import { performance } from "node:perf_hooks";

const emails = [
  "alice.smith@example.com",
  "not-an-email",
  "bob+tag@sub.domain.org",
  "bad space@domain.com",
  "user123@company.es",
  "@missing.local",
  "ok_user@service.io",
  "missing-dot@localhost",
];

{
  const re = /^[^@\s]+@[^@\s]+\.\w+$/;
  const t0 = performance.now();
  let hits = 0;
  for (let i = 0; i < 100000; i++) {
    if (re.test(emails[i & 7])) hits += 1;
  }
  const t1 = performance.now();
  console.log(`email_100k: ${(t1 - t0).toFixed(2)} ms (hits=${hits})`);
}

let logText = "";
for (let i = 0; i < 500; i++) {
  logText += `[INFO] evento #${i} fecha=2026-12-${i % 28 < 9 ? "0" : ""}${(i % 28) + 1} ok\n`;
}
{
  const re = /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/g;
  const t0 = performance.now();
  let count = 0;
  for (let r = 0; r < 50; r++) {
    re.lastIndex = 0;
    for (let m = re.exec(logText); m !== null; m = re.exec(logText)) {
      count += m[1].length + m[2].length + m[3].length;
    }
  }
  const t1 = performance.now();
  console.log(`dates_25k: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

let srcText = "";
for (let i = 0; i < 1200; i++) {
  srcText += `const value_${i} = 42; // comentario de relleno suficientemente largo para simular codigo\n`;
  if (i % 10 === 0) srcText += `export function handler_${i}(arg: string) { return arg; }\n`;
}
{
  const re = /function\s+(\w+)/g;
  const t0 = performance.now();
  let count = 0;
  for (let r = 0; r < 30; r++) {
    re.lastIndex = 0;
    for (let m = re.exec(srcText); m !== null; m = re.exec(srcText)) {
      count += m[1].length;
    }
  }
  const t1 = performance.now();
  console.log(`keyword_scan: ${(t1 - t0).toFixed(2)} ms (check=${count})`);
}

let repText = "";
for (let i = 0; i < 1500; i++) {
  repText += `line ${i}: status ok; error code 500; retrying...\n`;
}
{
  const re = /error/g;
  const t0 = performance.now();
  let totalLen = 0;
  for (let r = 0; r < 30; r++) {
    totalLen += repText.replace(re, "WARN").length;
  }
  const t1 = performance.now();
  console.log(`literal_replace: ${(t1 - t0).toFixed(2)} ms (check=${totalLen})`);
}

{
  const evil = "a".repeat(22) + "c";
  const re = /(a+)+b/;
  const t0 = performance.now();
  const m = re.test(evil);
  const t1 = performance.now();
  console.log(`redos_22: ${(t1 - t0).toFixed(2)} ms (matched=${m ? 1 : 0})`);
}
