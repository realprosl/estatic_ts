// Librería nativa de pruebas para Estatic (sin dependencias de Node ni libuv):
//
//   import { describe, test, assert, assertEq, report } from "estatic:test";
//
// Aprovecha estatic:meta (callerName, callerLine, argText) para reportar la
// expresión exacta y la línea donde falló cada aserción con coste cero en runtime
// cuando las pruebas pasan. Funciona en Estatic puro (sin --node ni --exceptions).

@include("runtime/lib/node/assert.hpp")
import { callerName, callerLine, argText } from "estatic:meta";
import { performance } from "estatic:perf";
import { setExitCode } from "./node/env";

@cpp_native("ets_node::assertText") function formatValue<T>(value: T): string;

export class TestSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;

  constructor(total: number, passed: number, failed: number, skipped: number, durationMs: number) {
    this.total = total;
    this.passed = passed;
    this.failed = failed;
    this.skipped = skipped;
    this.durationMs = durationMs;
  }
}

let suitePrefix: string = "";
let totalCount: number = 0;
let passedCount: number = 0;
let failedCount: number = 0;
let skippedCount: number = 0;
let totalDurationMs: number = 0;
let headerPrinted: boolean = false;

let inTest: boolean = false;
let currentFailed: boolean = false;
let currentErrors: string[] = [];

// Pila de hooks por nivel de describe: cada entrada guarda el tamaño anterior.
let beforeEachHooks: (() => void)[] = [];
let afterEachHooks: (() => void)[] = [];

function ensureHeader(): void {
  if (!headerPrinted) {
    headerPrinted = true;
    print("TAP version 13");
  }
}

function formatLocation(fn: string, line: number): string {
  const where: string = fn != "" ? fn : "<top-level>";
  return where + ":" + String(line);
}

function recordFailure(detail: string, message: string): void {
  const full: string = message != "" ? detail + "\n    mensaje:  " + message : detail;
  if (inTest) {
    currentFailed = true;
    currentErrors.push(full);
    return;
  }
  failedCount = failedCount + 1;
  setExitCode(1);
  printError("not ok - " + full);
}

function fullTestName(name: string): string {
  return suitePrefix == "" ? name : suitePrefix + " > " + name;
}

function formatMs(ms: number): string {
  const rounded: number = Math.round(ms * 100) / 100;
  return String(rounded) + " ms";
}

function finishCase(name: string, elapsedMs: number): void {
  totalCount = totalCount + 1;
  totalDurationMs = totalDurationMs + elapsedMs;
  if (!currentFailed) {
    passedCount = passedCount + 1;
    print("ok " + String(totalCount) + " - " + name + " (" + formatMs(elapsedMs) + ")");
  } else {
    failedCount = failedCount + 1;
    setExitCode(1);
    printError("not ok " + String(totalCount) + " - " + name + " (" + formatMs(elapsedMs) + ")");
    for (let i: number = 0; i < currentErrors.length; i = i + 1) {
      printError("  " + currentErrors[i]);
    }
  }
}

let suitePrefixStack: string[] = [];
let beforeLenStack: number[] = [];
let afterLenStack: number[] = [];

export function beginSuite(name: string): void {
  suitePrefixStack.push(suitePrefix);
  beforeLenStack.push(beforeEachHooks.length);
  afterLenStack.push(afterEachHooks.length);
  suitePrefix = suitePrefix == "" ? name : suitePrefix + " > " + name;
}

export function endSuite(): void {
  if (suitePrefixStack.length > 0) {
    suitePrefix = suitePrefixStack[suitePrefixStack.length - 1];
    suitePrefixStack.pop();
  } else {
    suitePrefix = "";
  }
  const prevBefore: number = beforeLenStack.length > 0 ? beforeLenStack[beforeLenStack.length - 1] : 0;
  if (beforeLenStack.length > 0) beforeLenStack.pop();
  const prevAfter: number = afterLenStack.length > 0 ? afterLenStack[afterLenStack.length - 1] : 0;
  if (afterLenStack.length > 0) afterLenStack.pop();
  while (beforeEachHooks.length > prevBefore) beforeEachHooks.pop();
  while (afterEachHooks.length > prevAfter) afterEachHooks.pop();
}

export function describe(name: string, fn: () => void): void {
  beginSuite(name);
  fn();
  endSuite();
}

export function context(name: string, fn: () => void): void {
  beginSuite(name);
  fn();
  endSuite();
}

export function beforeEach(fn: () => void): void {
  beforeEachHooks.push(fn);
}

export function afterEach(fn: () => void): void {
  afterEachHooks.push(fn);
}

export function test(name: string, fn: () => void): void {
  ensureHeader();
  const full: string = fullTestName(name);
  inTest = true;
  currentFailed = false;
  currentErrors = [];
  const t0: number = performance.now();
  for (let i: number = 0; i < beforeEachHooks.length; i = i + 1) {
    const hook: () => void = beforeEachHooks[i];
    hook();
  }
  fn();
  for (let i: number = afterEachHooks.length - 1; i >= 0; i = i - 1) {
    const hook: () => void = afterEachHooks[i];
    hook();
  }
  const elapsed: number = performance.now() - t0;
  inTest = false;
  finishCase(full, elapsed);
}

export async function testAsync(name: string, fn: () => Promise<void>): Promise<void> {
  ensureHeader();
  const full: string = fullTestName(name);
  inTest = true;
  currentFailed = false;
  currentErrors = [];
  const t0: number = performance.now();
  for (let i: number = 0; i < beforeEachHooks.length; i = i + 1) {
    const hook: () => void = beforeEachHooks[i];
    hook();
  }
  await fn();
  for (let i: number = afterEachHooks.length - 1; i >= 0; i = i - 1) {
    const hook: () => void = afterEachHooks[i];
    hook();
  }
  const elapsed: number = performance.now() - t0;
  inTest = false;
  finishCase(full, elapsed);
}

export function skip(name: string, _fn: () => void): void {
  ensureHeader();
  totalCount = totalCount + 1;
  skippedCount = skippedCount + 1;
  print("ok " + String(totalCount) + " - " + fullTestName(name) + " # SKIP");
}

export function summary(): TestSummary {
  return new TestSummary(totalCount, passedCount, failedCount, skippedCount, totalDurationMs);
}

export function report(): TestSummary {
  ensureHeader();
  print("1.." + String(totalCount));
  print("# tests " + String(totalCount));
  print("# pass " + String(passedCount));
  print("# fail " + String(failedCount));
  print("# skipped " + String(skippedCount));
  print("# duration " + formatMs(totalDurationMs));
  if (failedCount > 0) setExitCode(1);
  return summary();
}

export function resetTests(): void {
  suitePrefix = "";
  suitePrefixStack = [];
  beforeLenStack = [];
  afterLenStack = [];
  totalCount = 0;
  passedCount = 0;
  failedCount = 0;
  skippedCount = 0;
  totalDurationMs = 0;
  headerPrinted = false;
  inTest = false;
  currentFailed = false;
  currentErrors = [];
  beforeEachHooks = [];
  afterEachHooks = [];
}

// ── Aserciones con contexto en compilación (estatic:meta) ─────────────────

export function assert(
  condition: boolean,
  message: string = "",
  expr: string = argText(condition),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (condition) return;
  recordFailure("assert fallo (" + formatLocation(fn, line) + "): " + expr, message);
}

export function assertFalse(
  condition: boolean,
  message: string = "",
  expr: string = argText(condition),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (!condition) return;
  recordFailure("assertFalse fallo (" + formatLocation(fn, line) + "): se esperaba false para " + expr, message);
}

export function assertEq<T>(
  actual: T,
  expected: T,
  message: string = "",
  actualExpr: string = argText(actual),
  expectedExpr: string = argText(expected),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual == expected) return;
  const detail: string =
    "assertEq fallo (" + formatLocation(fn, line) + "): " + actualExpr + " == " + expectedExpr +
    "\n    actual:   " + formatValue<T>(actual) +
    "\n    esperado: " + formatValue<T>(expected);
  recordFailure(detail, message);
}

export function assertNeq<T>(
  actual: T,
  unexpected: T,
  message: string = "",
  actualExpr: string = argText(actual),
  unexpectedExpr: string = argText(unexpected),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual != unexpected) return;
  const detail: string =
    "assertNeq fallo (" + formatLocation(fn, line) + "): " + actualExpr + " != " + unexpectedExpr +
    "\n    valor:    " + formatValue<T>(actual);
  recordFailure(detail, message);
}

export function assertApprox(
  actual: number,
  expected: number,
  epsilon: number = 1e-9,
  message: string = "",
  actualExpr: string = argText(actual),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  const diff: number = Math.abs(actual - expected);
  if (diff <= epsilon) return;
  const detail: string =
    "assertApprox fallo (" + formatLocation(fn, line) + "): " + actualExpr +
    "\n    actual:   " + String(actual) +
    "\n    esperado: " + String(expected) + " (+/- " + String(epsilon) + ")" +
    "\n    diff:     " + String(diff);
  recordFailure(detail, message);
}

export function assertArrayEq<T>(
  actual: constRef<T[]>,
  expected: constRef<T[]>,
  message: string = "",
  actualExpr: string = argText(actual),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual.length != expected.length) {
    const detail: string =
      "assertArrayEq fallo (" + formatLocation(fn, line) + "): " + actualExpr +
      "\n    longitud actual:   " + String(actual.length) +
      "\n    longitud esperada: " + String(expected.length);
    recordFailure(detail, message);
    return;
  }
  for (let i: number = 0; i < actual.length; i = i + 1) {
    if (actual[i] != expected[i]) {
      const detail: string =
        "assertArrayEq fallo (" + formatLocation(fn, line) + "): " + actualExpr + "[" + String(i) + "]" +
        "\n    actual:   " + formatValue<T>(actual[i]) +
        "\n    esperado: " + formatValue<T>(expected[i]);
      recordFailure(detail, message);
      return;
    }
  }
}

export function assertContains(
  haystack: string,
  needle: string,
  message: string = "",
  haystackExpr: string = argText(haystack),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (haystack.includes(needle)) return;
  const detail: string =
    "assertContains fallo (" + formatLocation(fn, line) + "): " + haystackExpr +
    "\n    texto:    " + haystack +
    "\n    buscado:  " + needle;
  recordFailure(detail, message);
}

export function assertGt(
  actual: number,
  bound: number,
  message: string = "",
  actualExpr: string = argText(actual),
  boundExpr: string = argText(bound),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual > bound) return;
  recordFailure(
    "assertGt fallo (" + formatLocation(fn, line) + "): " + actualExpr + " > " + boundExpr +
    "\n    actual:   " + String(actual) + "\n    limite:   " + String(bound),
    message
  );
}

export function assertGte(
  actual: number,
  bound: number,
  message: string = "",
  actualExpr: string = argText(actual),
  boundExpr: string = argText(bound),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual >= bound) return;
  recordFailure(
    "assertGte fallo (" + formatLocation(fn, line) + "): " + actualExpr + " >= " + boundExpr +
    "\n    actual:   " + String(actual) + "\n    limite:   " + String(bound),
    message
  );
}

export function assertLt(
  actual: number,
  bound: number,
  message: string = "",
  actualExpr: string = argText(actual),
  boundExpr: string = argText(bound),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual < bound) return;
  recordFailure(
    "assertLt fallo (" + formatLocation(fn, line) + "): " + actualExpr + " < " + boundExpr +
    "\n    actual:   " + String(actual) + "\n    limite:   " + String(bound),
    message
  );
}

export function assertLte(
  actual: number,
  bound: number,
  message: string = "",
  actualExpr: string = argText(actual),
  boundExpr: string = argText(bound),
  fn: string = callerName(),
  line: number = callerLine()
): void {
  if (actual <= bound) return;
  recordFailure(
    "assertLte fallo (" + formatLocation(fn, line) + "): " + actualExpr + " <= " + boundExpr +
    "\n    actual:   " + String(actual) + "\n    limite:   " + String(bound),
    message
  );
}

export function fail(
  message: string = "fallo explicito",
  fn: string = callerName(),
  line: number = callerLine()
): void {
  recordFailure("fail (" + formatLocation(fn, line) + ")", message);
}
