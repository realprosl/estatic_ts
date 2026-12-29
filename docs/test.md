# `estatic:test` — Librería nativa de pruebas

`estatic:test` es la librería de pruebas nativa de Estatic:

- **Cero dependencias externas**: funciona en Estatic puro (sin `--node`, sin `--exceptions` y sin libuv).
- **Diagnósticos con `estatic:meta`**: cada aserción captura en tiempo de compilación la función llamante (`callerName()`), la línea (`callerLine()`) y el texto literal de las expresiones (`argText(...)`), con **coste cero en runtime cuando pasa**.
- **Salida TAP 13** con tiempos por prueba (`estatic:perf`), resumen final y código de salida automático (`1` si hay fallos).

## Ejemplo rápido

```ts
import {
  describe,
  test,
  beforeEach,
  assert,
  assertEq,
  assertArrayEq,
  report
} from "estatic:test";

let base: number = 0;

describe("aritmética", () => {
  beforeEach(() => { base = 10; });

  test("suma básica", () => {
    assert(base + 5 == 15);
    assertEq(base * 2, 20);
  });

  test("arrays", () => {
    const xs: number[] = [1, 2, 3];
    const ys: number[] = [1, 2, 3];
    assertArrayEq(xs, ys);
  });
});

report();
```

## Ejecución y suites

| Función | Descripción |
|---|---|
| `describe(name, fn)` | Agrupa pruebas con prefijo (`"a > b"`) y aísla los hooks `beforeEach`/`afterEach` de ese bloque. |
| `context(name, fn)` | Subgrupo anidable dentro de `describe(...)` con su propio ámbito de hooks. |
| `beginSuite(name)` / `endSuite()` | Anidación arbitraria de suites sin callbacks. |
| `test(name, fn)` | Ejecuta una prueba síncrona, mide su duración en ms y emite `ok` / `not ok`. |
| `testAsync(name, fn)` | Versión `async` (`await testAsync("...", async () => { ... })`). |
| `skip(name, fn)` | Marca el caso como `# SKIP` sin ejecutar `fn`. |
| `beforeEach(fn)` / `afterEach(fn)` | Hooks ejecutados antes y después de cada caso dentro del `describe` actual (los `afterEach` en orden inverso). |
| `summary()` | Devuelve un `TestSummary` (`total`, `passed`, `failed`, `skipped`, `durationMs`). |
| `report()` | Imprime el plan TAP (`1..N`) y el resumen final, fija `exitCode = 1` si hubo fallos y devuelve `TestSummary`. |
| `resetTests()` | Reinicia contadores y hooks (útil para suites embebidas). |

## Aserciones

Todas las aserciones aceptan un `message` opcional y rellenan automáticamente la expresión, la función llamante y el número de línea mediante `estatic:meta`:

| Aserción | Qué comprueba |
|---|---|
| `assert(cond, msg?)` | `cond === true` |
| `assertFalse(cond, msg?)` | `cond === false` |
| `assertEq<T>(actual, expected, msg?)` | `actual == expected` |
| `assertNeq<T>(actual, unexpected, msg?)` | `actual != unexpected` |
| `assertApprox(actual, expected, epsilon?, msg?)` | `Math.abs(actual - expected) <= epsilon` (por defecto `1e-9`) |
| `assertArrayEq<T>(actual, expected, msg?)` | Igualdad elemento a elemento sin copiar los arrays (`constRef<T[]>`) |
| `assertContains(haystack, needle, msg?)` | `haystack.includes(needle)` |
| `assertGt(a, b, msg?)` / `assertGte(a, b, msg?)` | `a > b` / `a >= b` |
| `assertLt(a, b, msg?)` / `assertLte(a, b, msg?)` | `a < b` / `a <= b` |
| `fail(msg?)` | Registra un fallo explícito en la línea actual |

Cuando una aserción falla dentro de `test(...)`, se muestran la función y línea exactas, las expresiones originales y los valores obtenidos/esperados, y el binario termina con código de salida `1`.
