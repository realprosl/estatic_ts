// types/estatic.d.ts: lo que `etsc init` copia para el editor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("estatic.d.ts declara los built-ins del dialecto", () => {
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  // Envoltorios genéricos del runtime. V22 quitó `Unq` y `Rc` del .d.ts
  // (los reemplaza `ptr<T>` y el futuro `weak<T>`); siguen reconociéndose
  // por el codegen para diagnóstico de código legacy, pero el editor ya
  // no debe verlos como tipos del dialecto.
  // `Promise` queda fuera a proposito: declararlo en el .d.ts choca con el
  // `Promise` estandar del servidor de TypeScript.
  for (const symbol of ["Optional", "Result", "Map", "Set"]) {
    assert.match(dts, new RegExp(`\\bclass\\s+${symbol}\\b`), `falta class ${symbol}`);
  }
  // Modificadores de memoria V22 (4) + readonly (existente).
  for (const symbol of ["ptr", "constPtr", "ref", "constRef", "rc", "constRc", "readonly"]) {
    assert.match(dts, new RegExp(`\\btype\\s+${symbol}\\b`), `falta type ${symbol}`);
  }
  // weak<T> (#244): solo deref(), sin los miembros de T.
  assert.match(dts, /interface\s+weak<T>\s*\{\s*deref\(\): Optional<rc<T>>;\s*\}/);
  // Símbolos V22 eliminados: NO deben aparecer en el .d.ts.
  for (const removed of ["Unq", "Rc", "Mut", "MutRef"]) {
    assert.doesNotMatch(dts, new RegExp(`\\bclass\\s+${removed}\\b`), `${removed} NO debe declararse como class (eliminado en V22)`);
    assert.doesNotMatch(dts, new RegExp(`\\btype\\s+${removed}\\b`), `${removed} NO debe declararse como type (eliminado/deprecado en V22)`);
  }
  // Numéricos concretos (V3).
  for (const num of ["i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "f32", "f64"]) {
    assert.match(dts, new RegExp(`\\btype\\s+${num}\\b`), `falta numérico ${num}`);
  }
  // Globales de runtime (RUNTIME_GLOBAL_NAMES en type-checker).
  assert.match(dts, /\bnamespace\s+console\b/);
  // path y process ya no son globales: se importan de estatic:path y
  // estatic:process (#292, #310).
  assert.doesNotMatch(dts, /\bnamespace\s+path\b/);
  assert.doesNotMatch(dts, /\bnamespace\s+process\b/);
  assert.match(dts, /\bnamespace\s+JSON\b/);
  // fs ya no es global: se importa de estatic:fs (#292).
  assert.doesNotMatch(dts, /\bnamespace\s+fs\b/);
  // Helpers del runtime que usan los ejemplos.
  assert.match(dts, /\bfunction\s+print\b/);
  assert.match(dts, /\bfunction\s+numberToString\b/);
  // declare global para que estén disponibles sin imports.
  assert.match(dts, /declare\s+global\s*\{/);

  // V23: match intrinsics con sintaxis compatible con TypeScript. El
  // dialecto expone 3 interfaces (MatchValueCase, MatchTypeCase,
  // MatchDefaultCase), un type union (MatchCase) y 4 funciones globales
  // (match, when, whenType, otherwise). Las funciones se declaran dentro
  // de `declare global` para que estén disponibles sin imports.
  assert.match(dts, /\binterface\s+MatchValueCase\b/);
  assert.match(dts, /\binterface\s+MatchTypeCase\b/);
  assert.match(dts, /\binterface\s+MatchDefaultCase\b/);
  assert.match(dts, /\btype\s+MatchCase\b/);
  assert.match(dts, /\bfunction\s+when\b/);
  assert.match(dts, /\bfunction\s+whenType\b/);
  assert.match(dts, /\bfunction\s+otherwise\b/);
  assert.match(dts, /\bfunction\s+match\b/);
});

test("estatic.d.ts declara métodos de instancia de Result<T, E>", () => {
  // El type-checker reconoce .isOk(), .value(), .error() sobre
  // Result<T, E> (ver type-checker.ts:2100-2108). Sin estas
  // declaraciones, el editor marca "Property 'isOk' does not exist
  // on type 'Result<string>'" cada vez que el usuario trata un
  // resultado de fs.readFileSync.
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  assert.match(dts, /class\s+Result<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*isOk\(\):\s*boolean/s,
    "Result.isOk() no está declarado");
  assert.match(dts, /class\s+Result<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*value\(\):\s*T/s,
    "Result.value() no está declarado");
  assert.match(dts, /class\s+Result<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*error\(\):\s*E/s,
    "Result.error() no está declarado");
});

test("estatic.d.ts declara métodos de instancia de Optional<T>", () => {
  // OPTIONAL_HELPERS en type-checker.ts:118-126 + ramas en 1896-1897.
  // El dialecto expone .isPresent(), .isEmpty(), .value(), .valueOr().
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  assert.match(dts, /class\s+Optional<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*isPresent\(\):\s*boolean/s,
    "Optional.isPresent() no está declarado");
  assert.match(dts, /class\s+Optional<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*isEmpty\(\):\s*boolean/s,
    "Optional.isEmpty() no está declarado");
  assert.match(dts, /class\s+Optional<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*value\(\):\s*T/s,
    "Optional.value() no está declarado");
  assert.match(dts, /class\s+Optional<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*valueOr\([^)]+\):\s*T/s,
    "Optional.valueOr() no está declarado");
  assert.match(dts, /class\s+Optional<[^>]+>\s+(?:extends\s+\S+\s+)?\{[^}]*take\(\):\s*Optional<T>/s,
    "Optional.take() no está declarado");
});

test("estatic.d.ts declara métodos de Map<K, V> y Set<T>", () => {
  // MAP_METHODS y SET_METHODS en type-checker.ts:199-214.
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  // Map.
  for (const method of ["get", "set", "has", "delete"]) {
    assert.match(dts, new RegExp(`\\b${method}\\(`), `Map.${method}() no está declarado`);
  }
  assert.match(dts, /readonly\s+size:\s*number/);
  // Set.
  for (const method of ["add", "has", "delete"]) {
    assert.match(dts, new RegExp(`\\b${method}\\(`), `Set.${method}() no está declarado`);
  }
});

test("estatic.d.ts declara interface con métodos de Array<T>", () => {
  // ARRAY_METHODS en type-checker.ts:227-254 (12 métodos + length).
  // El dialecto usa la forma canónica T[]; la interface ArrayLike<T>
  // cubre el sinónimo Array<T> y permite al editor hacer hover y
  // completions sobre métodos de instancia de arrays.
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  assert.match(dts, /\binterface\s+ArrayLike\b/);
  for (const method of [
    "filter", "map", "reduce", "forEach", "push", "find",
    "some", "every", "slice", "sort", "flatMap", "includes",
  ]) {
    // Buscamos el nombre del método como identificador seguido de `<` o `(`.
    // `<` cubre `filter<U extends T>(...)`; `(` cubre `forEach(...)`.
    assert.match(dts, new RegExp(`\\b${method}(?=\\s*[<(])`), `Array.${method}() no está declarado`);
  }
  assert.match(dts, /readonly\s+length:\s*number/);
});

test("estatic.d.ts declara helpers async (all, race, spawn, sleep)", () => {
  // sleep y spawn están registradas como funciones globales en
  // type-checker.ts:446-447. all y race son casos especiales del
  // type-checker (ASYNC_HELPERS en type-checker.ts:161-164) que
  // esperan/extraen de un array de Promise<T>.
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  // sleep y spawn.
  assert.match(dts, /function\s+sleep\s*\(\s*ms\s*:\s*number\s*\)\s*:\s*Promise<void>/,
    "sleep(ms: number) -> Promise<void> no está declarado");
  assert.match(dts, /function\s+spawn\s*\(\s*task\s*:\s*Promise<void>\s*\)\s*:\s*void/,
    "spawn(task: Promise<void>) -> void no está declarado");
  // all<T>(tasks: Promise<T>[]) -> T[].
  assert.match(dts, /function\s+all\s*<T>/,
    "all<T> no está declarado");
  assert.match(dts, /all\s*<T>\s*\(\s*tasks\s*:\s*Promise<T>\[\]\s*\)\s*:\s*T\[\]/,
    "all<T>(tasks: Promise<T>[]) -> T[] no está declarado con la firma correcta");
  // race<T>(tasks: Promise<T>[]) -> T.
  assert.match(dts, /function\s+race\s*<T>/,
    "race<T> no está declarado");
  assert.match(dts, /race\s*<T>\s*\(\s*tasks\s*:\s*Promise<T>\[\]\s*\)\s*:\s*T\b/,
    "race<T>(tasks: Promise<T>[]) -> T no está declarado con la firma correcta");
});

test("estatic.d.ts declara move<T>() como helper global", () => {
  // V22 (Memory Model v2) introdujo `move<T>(x: ptr<T>)` como helper
  // global que transfiere ownership. Sin esta declaración el editor
  // marca "Cannot find name 'move'" en cualquier programa que use
  // `let q: std<Counter> = move(p);`. Ver type-checker.ts:rama de
  // `move` en expression() (HELPER_METADATA también lo lista).
  const dts = readFileSync("types/estatic.d.ts", "utf8");
  // move<T>(x: ptr<T>) -> ptr<T>.
  assert.match(dts, /function\s+move\s*<T>/,
    "move<T> no está declarado");
  assert.match(dts, /move\s*<T>\s*\(\s*x\s*:\s*ptr<T>\s*\)\s*:\s*ptr<T>/,
    "move<T>(x: ptr<T>) -> ptr<T> no está declarado con la firma correcta");
  // constPtr<T> también es válido para move(x).
  assert.match(dts, /move\s*<T>\s*\(\s*x\s*:\s*constPtr<T>\s*\)\s*:\s*constPtr<T>/,
    "move<T>(x: constPtr<T>) -> constPtr<T> no está declarado");
});

