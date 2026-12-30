import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";
import { assertNoInternalNames } from "../diag/diagnostic-contract.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-diag-451-"));
let seq = 0;

before(async () => {
  if (etsc === "") etsc = await buildNativeCompiler();
});
after(() => rmSync(directory, { recursive: true, force: true }));

function write(source: string): string {
  const file = join(directory, `d${seq++}.ts`);
  writeFileSync(file, source);
  return file;
}

function check(source: string, extraArgs: string[] = [], lang = "es") {
  const file = write(source);
  return spawnSync(etsc, [file, "--check", "--no-progress", ...extraArgs], {
    cwd: directory,
    encoding: "utf8",
    timeout: 60000,
    env: { ...process.env, ESTC_ROOT: root, ESTC_LANG: lang, NO_COLOR: "1" },
  });
}

test("catálogos messages/es.json y en.json: válidos y cada código base E#### tiene explicacion", () => {
  const es = JSON.parse(readFileSync(join(root, "messages/es.json"), "utf8")) as Record<string, any>;
  const en = JSON.parse(readFileSync(join(root, "messages/en.json"), "utf8")) as Record<string, any>;
  const baseCodes = Object.keys(es).filter((k) => /^E\d{4}$/.test(k));
  assert.ok(baseCodes.length >= 35);
  for (const code of baseCodes) {
    assert.ok(typeof es[code].explicacion === "string" && es[code].explicacion.length > 10, `falta explicacion en es.json para ${code}`);
    assert.ok(en[code] && typeof en[code].explicacion === "string" && en[code].explicacion.length > 10, `falta explicacion en en.json para ${code}`);
    if (typeof es[code].mensaje === "string") assertNoInternalNames(es[code].mensaje);
    if (typeof en[code].mensaje === "string") assertNoInternalNames(en[code].mensaje);
  }
});

test("#451 ejemplo 1: argumentos faltantes (E3007) muestra declaración, parámetro y etiqueta", () => {
  const res = check(`function f(a: number, b: number): number { return a + b; }\nprint(f(1));\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3007\]/);
  assert.match(res.stderr, /'f' se declara aquí/);
  assert.match(res.stderr, /parámetro 'b' declarado aquí/);
  assert.match(res.stderr, /falta el argumento 'b: number'/);
  assert.match(res.stderr, /etsc --explain E3007/);
  assertNoInternalNames(res.stderr);
});

test("#451 ejemplo 2: tipo de argumento incorrecto (E3008) señala el parámetro y etiqueta el argumento", () => {
  const res = check(`function f(x: number): number { return x; }\nprint(f("a"));\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3008\]/);
  assert.match(res.stderr, /parámetro 'x' declarado aquí/);
  assert.match(res.stderr, /\^\^\^ se esperaba 'number', se encontró 'string'/);
  assertNoInternalNames(res.stderr);
});

test("#451 ejemplo 3: new de tipo no clase (E3014) da código y ayuda concreta para Array", () => {
  const res = check(`let p: ptr<number[]> = new Array<number>();\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3014\]/);
  assert.match(res.stderr, /ayuda: usa 'const xs: T\[\] = \[\]'/);
  assert.match(res.stderr, /etsc --explain E3014/);
  assertNoInternalNames(res.stderr);
});

test("#451 ejemplo 4: campo desconocido (E3015) y campo faltante (E3016) muestran campos del tipo y declaración", () => {
  const res = check(`interface I { a: number; }\nconst o: I = { a: 1, b: 2 };\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3015\]/);
  assert.match(res.stderr, /campos de 'I': a/);
  assert.match(res.stderr, /'I' se declara aquí/);
  assertNoInternalNames(res.stderr);

  const missing = check(`interface I { alpha: number; beta: string; }\nconst o: I = { alpha: 1 };\n`);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /error\[E3016\]/);
  assert.match(missing.stderr, /campo 'beta' declarado aquí/);
});

test("#451 ejemplo 5: for..of sobre tipo no iterable (E3020) nunca filtra ForOfStatement", () => {
  const res = check(`for (const x of 5) print(x);\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3020\]/);
  assert.match(res.stderr, /'number' no es iterable/);
  assert.match(res.stderr, /for \(let i = 0; i < N; i\+\+\)/);
  assert.doesNotMatch(res.stderr, /ForOfStatement/);
  assertNoInternalNames(res.stderr);
});

test("#451 ejemplo 6: Promise sin await (E3001) muestra sugerencia +++ con await y JSON LSP", () => {
  const src = `async function g(): Promise<number> { return 1; }\nconst n: number = g();\n`;
  const res = check(src);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E3001\]/);
  assert.match(res.stderr, /esto es una 'Promise<number>'; falta 'await'/);
  assert.match(res.stderr, /const n: number = await g\(\);/);
  assert.match(res.stderr, /\+\+\+\+\+\+/);

  const jsonRes = check(src, ["--format", "json"]);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const parsed = JSON.parse(jsonRes.stdout) as { file: string; diagnostics: any[] }[];
  const entry = parsed.find((f) => f.diagnostics.length > 0);
  assert.ok(entry, "debería haber un fichero con diagnósticos");
  const diag = entry.diagnostics[0];
  assert.equal(diag.code, "E3001");
  assert.ok(diag.related.length >= 1, "JSON debería incluir ubicaciones relacionadas");
  assert.ok(diag.suggestions.length >= 1, "JSON debería incluir sugerencias de arreglo rápido");
  assert.equal(diag.suggestions[0].replacement, "await ");
});

test("#451 ejemplo 7: préstamos (E4203 y E4207) sin jerga interna y con origen del préstamo", () => {
  const res = check(`let xs: number[] = [1, 2];\nconst r: ref<number[]> = xs;\nxs.push(3);\nprint(r.length);\n`);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /error\[E4203\]:.*una variable global/);
  assert.match(res.stderr, /error\[E4207\]/);
  assert.match(res.stderr, /el préstamo activo 'r' empieza aquí/);
  assertNoInternalNames(res.stderr);
});

test("#451 binder: declaración duplicada (E2003) señala la declaración previa y soporta ESTC_LANG=en", () => {
  const src = `const x: number = 1;\nconst x: number = 2;\n`;
  const es = check(src, [], "es");
  assert.equal(es.status, 1);
  assert.match(es.stderr, /error\[E2003\]/);
  assert.match(es.stderr, /'x' ya se declaró aquí/);

  const en = check(src, [], "en");
  assert.equal(en.status, 1);
  assert.match(en.stderr, /error\[E2003\]: duplicate declaration 'x'/);

  const explain = spawnSync(etsc, ["--explain", "E3020"], {
    cwd: directory,
    encoding: "utf8",
    env: { ...process.env, ESTC_ROOT: root, ESTC_LANG: "en" },
  });
  assert.equal(explain.status, 0);
  assert.match(explain.stdout, /E3020:/);
  assert.match(explain.stdout, /Symbol\.iterator/);
});

test("diagnósticos v2: diff visual de tipos, sugerencias -/+ y auto-import con etsc --fix", () => {
  // 1. Diff visual de tipos compuestos (Promise<number> vs Promise<string>)
  const typeDiff = check(`async function f(): Promise<number> { return 1; }\nconst p: Promise<string> = f();\n`);
  assert.equal(typeDiff.status, 1);
  assert.match(typeDiff.stderr, /diferencia de tipos:/);
  assert.match(typeDiff.stderr, /esperado:\s+Promise<string>/);
  assert.match(typeDiff.stderr, /encontrado:\s+Promise<number>/);

  // 2a. Typo de variable (binder): mostrar diff -/+, --fix no renombra sin --unsafe, --fix --unsafe sí lo aplica
  const typoFile = write(`const contador: number = 1;\nprint(String(contado));\n`);
  const beforeTypo = spawnSync(etsc, [typoFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(beforeTypo.status, 1);
  assert.match(beforeTypo.stderr, /cambia 'contado' por 'contador'/);

  const originalTypo = readFileSync(typoFile, "utf8");
  const safeFix = spawnSync(etsc, [typoFile, "--fix"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(safeFix.status, 1);
  assert.equal(readFileSync(typoFile, "utf8"), originalTypo);

  const dry = spawnSync(etsc, [typoFile, "--fix", "--unsafe", "--dry-run"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /\[dry-run\]/);
  assert.equal(readFileSync(typoFile, "utf8"), originalTypo);

  const appliedTypo = spawnSync(etsc, [typoFile, "--fix", "--unsafe"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(appliedTypo.status, 0, appliedTypo.stderr);
  assert.match(appliedTypo.stdout, /arreglo aplicado/);
  const afterTypo = spawnSync(etsc, [typoFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(afterTypo.status, 0, afterTypo.stderr);

  // 2b. Reasignación a const (checker E3003): diff const -> let y arreglo automático con etsc --fix
  const constFile = write(`const contador: number = 1;\ncontador = 2;\nprint(String(contador));\n`);
  const beforeConst = spawnSync(etsc, [constFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(beforeConst.status, 1);
  assert.match(beforeConst.stderr, /cambia 'const' por 'let'/);
  const appliedConst = spawnSync(etsc, [constFile, "--fix"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(appliedConst.status, 0, appliedConst.stderr);
  const afterConst = spawnSync(etsc, [constFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(afterConst.status, 0, afterConst.stderr);

  // 3. Auto-import desde estatic:meta con etsc --fix
  const autoImpFile = write(`print(typeName<number>());\n`);
  const impCheck = spawnSync(etsc, [autoImpFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(impCheck.status, 1);
  assert.match(impCheck.stderr, /importa 'typeName' desde 'estatic:meta'/);
  const impFix = spawnSync(etsc, [autoImpFile, "--fix"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(impFix.status, 0, impFix.stderr);
  const impAfter = spawnSync(etsc, [autoImpFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(impAfter.status, 0, impAfter.stderr);

  // 4. await fuera de async + --fix
  const asyncFile = write(`async function getNum(): Promise<number> { return 42; }\nfunction run(): Promise<number> { return await getNum(); }\n`);
  const asyncCheck = spawnSync(etsc, [asyncFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(asyncCheck.status, 1);
  assert.match(asyncCheck.stderr, /añade 'async' a esta función/);
  const asyncFix = spawnSync(etsc, [asyncFile, "--fix"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(asyncFix.status, 0, asyncFix.stderr);
  const asyncAfter = spawnSync(etsc, [asyncFile, "--check", "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 60000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(asyncAfter.status, 0, asyncAfter.stderr);

  // 5. Línea de vida de ownership/préstamos (E4102 y E4207) y --max-errors
  const moveRes = check(`function f(): void {\n  let xs: number[] = [1, 2];\n  const ys: number[] = move(xs);\n  print(String(xs.length + ys.length));\n}\n`);
  assert.equal(moveRes.status, 1);
  assert.match(moveRes.stderr, /error\[E4102\]/);
  assert.match(moveRes.stderr, /1\. 'xs' se transfirió con move\(\) aquí/);
  assert.match(moveRes.stderr, /2\. uso de 'xs' después de moverlo/);

  const maxErrRes = check(`const a: number = "x";\nconst b: number = "y";\nconst c: number = "z";\n`, ["--max-errors", "1"]);
  assert.equal(maxErrRes.status, 1);
  assert.match(maxErrRes.stderr, /2 errores adicionales ocultos/);
});

