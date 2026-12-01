#!/usr/bin/env node
// Convierte los fallos de un registro TAP de `node --test` en anotaciones de
// GitHub Actions: así se ven en la PR sin abrir el registro del trabajo.
//
//   node scripts/ci-annotate.mjs <registro>
import { existsSync, readFileSync } from "node:fs";

const file = process.argv[2];
if (!file || !existsSync(file)) process.exit(0);
const lines = readFileSync(file, "utf8").split("\n");
const escape = (text) => text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
const property = (text) => escape(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
let count = 0;
for (let at = 0; at < lines.length && count < 9; at++) {
  const match = /^\s*not ok \d+ - (.*)$/.exec(lines[at]);
  if (!match || / # TODO/.test(match[1])) continue;
  // El bloque YAML va de `---` a `...`.
  const block = [];
  for (let next = at + 1; next < lines.length && lines[next].trim() !== "..."; next++) block.push(lines[next]);
  const from = block.findIndex((line) => /^\s*error:/.test(line));
  const text = block.slice(Math.max(0, from)).join("\n");
  // Un grupo que solo falla por sus subpruebas no aporta nada.
  if (/error: '\d+ subtests? failed'/.test(text)) continue;
  console.log(`::error title=${property(match[1])}::${escape(text.slice(0, 3000))}`);
  count++;
}
