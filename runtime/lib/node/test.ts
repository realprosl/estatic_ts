// node:test ligero para ejecutar pruebas TS nativas con `etsc run --node`.

import { setExitCode } from "./env";

class TestCase {
  name: string;
  run: () => Promise<void>;
  constructor(name: string, run: () => Promise<void>) {
    this.name = name;
    this.run = run;
  }
}

let prefix: string = "";
let scheduled: boolean = false;
let cases: TestCase[] = [];
let beforeHooks: (() => Promise<void>)[] = [];
let afterHooks: (() => Promise<void>)[] = [];
let beforeEachHooks: (() => Promise<void>)[] = [];
let afterEachHooks: (() => Promise<void>)[] = [];

async function runAll(): Promise<void> {
  let passed: number = 0;
  let failed: number = 0;

  const befores: (() => Promise<void>)[] = beforeHooks.slice(0);
  const allCases: TestCase[] = cases.slice(0);
  const beforeEaches: (() => Promise<void>)[] = beforeEachHooks.slice(0);
  const afterEaches: (() => Promise<void>)[] = afterEachHooks.slice(0);
  const afters: (() => Promise<void>)[] = afterHooks.slice(0);

  for (let i: number = 0; i < befores.length; i = i + 1) {
    const fn: () => Promise<void> = befores[i];
    try { await fn(); } catch (e) { printError("not ok - before hook: " + e.message); setExitCode(1); return; }
  }

  for (let i: number = 0; i < allCases.length; i = i + 1) {
    const itemName: string = allCases[i].name;
    const itemRun: () => Promise<void> = allCases[i].run;
    let ok: boolean = true;
    let errMsg: string = "";
    try {
      for (let b: number = 0; b < beforeEaches.length; b = b + 1) {
        const hook: () => Promise<void> = beforeEaches[b];
        await hook();
      }
      await itemRun();
      for (let a: number = 0; a < afterEaches.length; a = a + 1) {
        const hook: () => Promise<void> = afterEaches[a];
        await hook();
      }
    } catch (e) {
      ok = false;
      errMsg = e.message;
    }
    if (ok) {
      passed = passed + 1;
      print("ok - " + itemName);
    } else {
      failed = failed + 1;
      printError("not ok - " + itemName + (errMsg != "" ? "\n  " + errMsg : ""));
    }
  }

  for (let i: number = 0; i < afters.length; i = i + 1) {
    const fn: () => Promise<void> = afters[i];
    try { await fn(); } catch (e) { failed = failed + 1; printError("not ok - after hook: " + e.message); }
  }

  if (failed > 0) setExitCode(1);
}

function ensureScheduled(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout((): void => { runAll(); }, 0);
}

function wrapSync(fn: () => void): () => Promise<void> {
  return async (): Promise<void> => { fn(); };
}

export function test(name: string, fn: () => Promise<void>): void {
  const full: string = prefix == "" ? name : prefix + " > " + name;
  cases.push(new TestCase(full, fn));
  ensureScheduled();
}

export function test<F extends () => void>(name: string, fn: F): void {
  const full: string = prefix == "" ? name : prefix + " > " + name;
  const run: () => void = fn;
  cases.push(new TestCase(full, wrapSync(run)));
  ensureScheduled();
}

export function it(name: string, fn: () => Promise<void>): void { test(name, fn); }
export function it<F extends () => void>(name: string, fn: F): void { test<F>(name, fn); }

export function describe(name: string, fn: () => void): void {
  const prev: string = prefix;
  prefix = prev == "" ? name : prev + " > " + name;
  fn();
  prefix = prev;
}

export function before(fn: () => Promise<void>): void { beforeHooks.push(fn); ensureScheduled(); }
export function before<F extends () => void>(fn: F): void { const run: () => void = fn; beforeHooks.push(wrapSync(run)); ensureScheduled(); }
export function after(fn: () => Promise<void>): void { afterHooks.push(fn); ensureScheduled(); }
export function after<F extends () => void>(fn: F): void { const run: () => void = fn; afterHooks.push(wrapSync(run)); ensureScheduled(); }
export function beforeEach(fn: () => Promise<void>): void { beforeEachHooks.push(fn); ensureScheduled(); }
export function beforeEach<F extends () => void>(fn: F): void { const run: () => void = fn; beforeEachHooks.push(wrapSync(run)); ensureScheduled(); }
export function afterEach(fn: () => Promise<void>): void { afterEachHooks.push(fn); ensureScheduled(); }
export function afterEach<F extends () => void>(fn: F): void { const run: () => void = fn; afterEachHooks.push(wrapSync(run)); ensureScheduled(); }
