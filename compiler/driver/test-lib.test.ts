// Tests de la librería nativa estatic:test (en Estatic puro, sin --node ni --exceptions).
// Compila y ejecuta con ASan/UBSan/LSan (detect_leaks=1).

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-test-lib-"));
let seq = 0;

before(async () => {
  if (etsc === "") etsc = await buildNativeCompiler();
});
after(() => rmSync(directory, { recursive: true, force: true }));

const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"];

function compileAndRunRaw(source: string, extraArgs: string[] = []): { status: number; stdout: string; stderr: string } {
  const file = join(directory, `t${seq++}.ts`);
  writeFileSync(file, source);
  const cpp = file.replace(/\.ts$/, ".cpp");
  const out = file.replace(/\.ts$/, ".bin");
  const build = spawnSync(etsc, [file, "--build", "-o", cpp, "--binary", out, "--no-progress", ...sanitize, ...extraArgs], {
    cwd: directory,
    encoding: "utf8",
    timeout: 90000,
    env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(build.status, 0, `falló al compilar:\n${build.stdout}\n${build.stderr}`);
  const run = spawnSync(out, [], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" },
  });
  // Nunca debe haber errores de ASan/UBSan/LSan.
  assert.doesNotMatch(run.stderr, /AddressSanitizer|LeakSanitizer|runtime error:/, `sanitizer:\n${run.stderr}`);
  return { status: run.status ?? -1, stdout: run.stdout, stderr: run.stderr };
}

test("estatic:test: suites anidadas, hooks beforeEach/afterEach, skip y todas las aserciones en verde", () => {
  const res = compileAndRunRaw(`
    import {
      describe, context, test, skip, beforeEach, afterEach,
      assert, assertFalse, assertEq, assertNeq, assertApprox,
      assertArrayEq, assertContains, assertGt, assertGte, assertLt, assertLte,
      report
    } from "estatic:test";

    let log: string[] = [];
    let counter: number = 0;

    describe("matemáticas", () => {
      beforeEach(() => { counter = 10; log.push("before-outer"); });
      afterEach(() => { log.push("after-outer"); });

      test("aritmética básica", () => {
        assert(counter + 5 == 15);
        assertFalse(counter < 0);
        assertEq(counter * 2, 20);
        assertNeq(counter, 99);
        assertApprox(0.1 + 0.2, 0.3, 1e-9);
        assertGt(counter, 5);
        assertGte(counter, 10);
        assertLt(counter, 20);
        assertLte(counter, 10);
      });

      context("subgrupo", () => {
        beforeEach(() => { counter = counter + 1; log.push("before-inner"); });
        afterEach(() => { log.push("after-inner"); });

        test("hereda y aísla hooks", () => {
          assertEq(counter, 11);
          const xs: number[] = [1, 2, 3];
          const ys: number[] = [1, 2, 3];
          assertArrayEq(xs, ys);
          assertContains("hola estatic", "estatic");
        });
      });

      test("los hooks internos no escapan al grupo externo", () => {
        assertEq(counter, 10);
      });

      skip("pendiente", () => {
        assert(false);
      });
    });

    const s = report();
    print("SUMMARY=" + String(s.total) + ":" + String(s.passed) + ":" + String(s.failed) + ":" + String(s.skipped));
    print("HOOKS=" + log.join(","));
  `);
  assert.equal(res.status, 0, `stderr:\n${res.stderr}`);
  assert.match(res.stdout, /TAP version 13/);
  assert.match(res.stdout, /ok 1 - matemáticas > aritmética básica \(/);
  assert.match(res.stdout, /ok 2 - matemáticas > subgrupo > hereda y aísla hooks \(/);
  assert.match(res.stdout, /ok 3 - matemáticas > los hooks internos no escapan al grupo externo \(/);
  assert.match(res.stdout, /ok 4 - matemáticas > pendiente # SKIP/);
  assert.match(res.stdout, /1\.\.4/);
  assert.match(res.stdout, /# pass 3/);
  assert.match(res.stdout, /# fail 0/);
  assert.match(res.stdout, /# skipped 1/);
  assert.match(res.stdout, /SUMMARY=4:3:0:1/);
  assert.match(
    res.stdout,
    /HOOKS=before-outer,after-outer,before-outer,before-inner,after-inner,after-outer,before-outer,after-outer/
  );
});

test("estatic:test: fallos reportan expresión original (argText), función llamante (callerName), línea (callerLine) y exitCode=1", () => {
  const res = compileAndRunRaw(`
    import { test, assert, assertEq, assertArrayEq, assertContains, fail, report } from "estatic:test";

    function verificarSaldo(saldo: number): void {
      assert(saldo > 100, "saldo insuficiente");
      assertEq(saldo + 5, 50);
    }

    test("diagnosticos precisos", () => {
      verificarSaldo(20);
      const a: number[] = [1, 2, 3];
      const b: number[] = [1, 9, 3];
      assertArrayEq(a, b);
      assertContains("estatic", "rust");
      fail("corte manual");
    });

    test("caso que pasa", () => {
      assertEq(2 + 2, 4);
    });

    report();
  `);
  assert.equal(res.status, 1, `esperaba exitCode 1, obtuvo ${res.status}`);
  assert.match(res.stderr, /not ok 1 - diagnosticos precisos/);
  assert.match(res.stderr, /assert fallo \(verificarSaldo:5\): saldo > 100/);
  assert.match(res.stderr, /mensaje:\s+saldo insuficiente/);
  assert.match(res.stderr, /assertEq fallo \(verificarSaldo:6\): saldo \+ 5 == 50/);
  assert.match(res.stderr, /actual:\s+25/);
  assert.match(res.stderr, /esperado:\s+50/);
  assert.match(res.stderr, /assertArrayEq fallo \(.*:13\): a\[1\]/);
  assert.match(res.stderr, /assertContains fallo \(.*:14\): "estatic"/);
  assert.match(res.stderr, /fail \(.*:15\)/);
  assert.match(res.stderr, /corte manual/);
  assert.match(res.stdout, /ok 2 - caso que pasa/);
  assert.match(res.stdout, /# pass 1/);
  assert.match(res.stdout, /# fail 1/);
});

test("estatic:test: testAsync funciona con funciones async y await", () => {
  const res = compileAndRunRaw(`
    import { testAsync, assertEq, report } from "estatic:test";

    async function doble(n: number): Promise<number> {
      return n * 2;
    }

    async function main(): Promise<void> {
      await testAsync("cálculo async", async () => {
        const v: number = await doble(21);
        assertEq(v, 42);
      });
      report();
    }

    await main();
  `);
  assert.equal(res.status, 0, `stderr:\n${res.stderr}`);
  assert.match(res.stdout, /ok 1 - cálculo async \(/);
  assert.match(res.stdout, /# pass 1/);
  assert.match(res.stdout, /# fail 0/);
});
