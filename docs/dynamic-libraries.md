# Librerías dinámicas

Estatic puede **crear** librerías dinámicas (`.so` / `.dylib`) desde código Estatic y **cargarlas** con la
biblioteca estándar `estatic:dynlib`. Un «plugin» no es un concepto del dialecto: lo definen los proyectos
que usan esto (por ejemplo, pro-agent).

## Crear una librería

```ts
let counter: number = 0;
@dlexport("add") function add(a: number, b: number): number { return a + b; }
@dlexport("fail") function fail(x: string): Result<string> { return err<string>("mal " + x); }
```

```sh
etsc build lib.ts --shared --binary libx.so
```

- `@dlexport("símbolo")` exige una función síncrona, sin capturas, con nombre de símbolo C válido y único.
- Parámetros: `string`, `number`, `boolean`. Resultado: `void`, `string`, `number`, `boolean` o `Result<esos, string>`.
- `--shared` necesita al menos un `@dlexport`. Los globales de módulo se inicializan al cargar la librería.

## ABI `ets-dl-1` (todo texto)

Por cada export: `extern "C" int nombre(int argc, const char* const* argv, char** result, char** error)`;
devuelve 0 si va bien y 1 si hay error. Las cadenas devueltas se liberan con `ets_dl_free`.
`ets_dl_exports()` lista `nombre(tipos):resultado`.

## Cargar una librería

```ts
import { openLibrary, closeLibrary, libraryExports, callLibrary } from "estatic:dynlib";
const lib = openLibrary("./libx.so");          // Result<number, string>
const r = callLibrary(lib.value(), "add", ["2", "3"]);   // Result<string, string> -> "5"
```

## Límites

- Solo tipos de texto; no hay FFI genérico.
- Cada librería lleva su propia copia del runtime (no se comparten objetos entre librerías).
- Es código nativo con todos los permisos del proceso: carga solo librerías de confianza.
- Linux y macOS (probado en Linux).
