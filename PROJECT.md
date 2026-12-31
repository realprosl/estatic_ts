# Estatic — Guía de desarrollo

Este documento contiene las reglas técnicas para trabajar en el repositorio.
Las limitaciones del lenguaje están en [`LIMITATIONS.md`](./LIMITATIONS.md) y los
cambios por versión en [`CHANGELOG.md`](./CHANGELOG.md).

## Objetivo

Este repositorio implementa **Estatic**, un lenguaje de sintaxis inspirada en TypeScript
que compila a **C++20** y **WebAssembly 1.0** (`--target wasm`). No pretende aceptar
TypeScript arbitrario: prioriza tipado estático, ownership explícito, RAII y costes visibles.

Principios que deben conservarse:

- Por defecto sin excepciones en el código generado; los errores recuperables usan
  `Result<T>` (con modo opt-in `--exceptions`).
- Por defecto clases por valor y composición, sin herencia ni vtables implícitas
  (con modos opt-in `--ref-objects` y `--inheritance`).
- `T` significa valor; `ptr<T>` ownership exclusivo; `ref<T>` y
  `constRef<T>` préstamos.
- El grafo de módulos y los backends utilizados se resuelven durante la
  compilación.
- El runtime C++ se compila con C++20 y `-fno-exceptions`.
- El compilador no necesita Node.js; solo lo usan las pruebas.

## Requisitos

- Node.js 22.6 o posterior, solo para las pruebas.
- Un compilador C++20, preferiblemente GCC 13+ o Clang equivalente.
- `libuv` para las funciones async y de red.
- OpenSSL y libcurl únicamente para las funcionalidades que los requieren.
- Drogon únicamente cuando se selecciona el backend HTTP `drogon`.

La instalación se explica en [`INSTALL.md`](./INSTALL.md). `compiler/ast`,
`parser`, `checker`, `ir` y `backend` son submódulos; ver
[`docs/repositories.md`](./docs/repositories.md).

## Comandos habituales

```bash
# Ejecutar la suite declarada por el proyecto
npm test

# Suite rápida de verificación local
npm run test:fast

# Pruebas del backend WebAssembly 1.0
npm run test:wasm

# Pruebas nativas de memoria (requieren libuv y sanitizers)
npm run test:memory

# Crear un proyecto de ejemplo
etsc init ./mi-proyecto

# Compilar y ejecutar un archivo
etsc run examples/hello.ts
```

No se debe codificar una ruta absoluta del checkout en fuentes, pruebas o
documentación. Los scripts deben derivar la raíz desde su ubicación o desde
la configuración del proyecto.

## Arquitectura

| Área | Ruta | Responsabilidad |
|---|---|---|
| Lexer | `compiler/lexer/` | Texto a tokens |
| Parser y AST | `compiler/ast/`, `compiler/parser/` | Vocabulario del AST y tokens a árbol sintáctico |
| Módulos y símbolos | `compiler/modules/`, `compiler/binder/` | Grafo, visibilidad e identidad de símbolos |
| Semántica | `compiler/checker/` | Tipos, moves, préstamos, efectos y `comptime` |
| IR | `compiler/ir/` | AST comprobado a `ets-ir-2` verificado |
| Codegen C++ | `compiler/backend/cpp/` | IR a C++20 |
| Codegen WASM | `compiler/wasm/` | IR a WebAssembly 1.0 nativo (`.wasm` + `.mjs`) |
| Build y CLI | `compiler/driver/` | Caché, compilación nativa, `--fix`, `fmt`, `watch` y UX |
| Semilla | `native-cpp/` | C++ en punto fijo con el que se construye el compilador |
| Runtime | `runtime/` | Tipos y operaciones usadas por el C++ generado |
| Pruebas | `test/` | Unitarias, integración, E2E y regresiones |

El pipeline actual es completamente modular y autoalojado: cada módulo se resuelve por
identidad de símbolo (`compiler/binder/`), pasa por el comprobador semántico nativo
(`compiler/checker/`), baja a la IR tipada y verificada `ets-ir-2` (`compiler/ir/`) y
genera código mediante el backend seleccionado (`compiler/backend/cpp/` o `compiler/wasm/`).

## Flujo para un cambio

1. Reproducir el comportamiento con la prueba más pequeña posible.
2. Cambiar una sola capa cuando sea suficiente; si el cambio cruza lexer,
   parser, checker y codegen, mantener pruebas en cada frontera.
3. Ejecutar las pruebas unitarias específicas.
4. Ejecutar `npm test` antes de entregar el cambio.
5. Para cambios de runtime, ejecutar sanitizers y pruebas nativas cuando las
   dependencias estén disponibles.
6. Actualizar `README.md`, `LIMITATIONS.md` o el documento técnico afectado.

No se deben incluir credenciales, identificadores personales, rutas de una
máquina concreta ni instrucciones de servicios privados en el repositorio.

## Política de pruebas

Una prueba de transpilación que solo compara strings C++ no demuestra que el
programa sea correcto. Según el cambio, cubrir:

- diagnóstico negativo del lexer/parser/checker;
- forma del C++ generado;
- compilación con GCC y, cuando sea posible, Clang;
- ejecución del binario y comparación de stdout/stderr;
- ASan/UBSan/LeakSanitizer para ownership y runtime;
- TSan o pruebas de estrés para concurrencia;
- límites y entradas hostiles para HTTP, parsing y `comptime`.

Las pruebas de red deben poder ejecutarse en puertos locales efímeros y no
depender de servicios externos.

## Reglas para `comptime`

`comptime` es un intérprete de AST deliberadamente restringido. Debe seguir
siendo determinista y no obtener acceso implícito a archivos, red, reloj,
procesos o aleatoriedad.

Todo cambio en este subsistema debe preservar:

- límites de instrucciones, recursión y memoria;
- diagnósticos con el span del código fuente;
- separación entre símbolos de módulos;
- semántica numérica compatible con los tipos del dialecto;
- cortocircuito de `&&`, `||` y `??`: no evaluar ramas que no se ejecutan,
  tampoco sus efectos ni errores;
- ausencia de ejecución de JavaScript arbitrario.

`@cppgen` es un escape inseguro porque inyecta C++ literal. Su uso debe ser
explícito, auditable y limitado. `@etsgen` debe evolucionar hacia generación
de AST tipado, no manipulación de C++ mediante expresiones regulares.

## Documentación

- [`README.md`](./README.md): instalación, sintaxis y uso.
- [`LIMITATIONS.md`](./LIMITATIONS.md): soporte y límites conocidos.
- [`docs/README.md`](./docs/README.md): índice técnico.

Si la documentación y el código discrepan, el comportamiento probado del
código tiene prioridad y la documentación debe corregirse en el mismo cambio.
