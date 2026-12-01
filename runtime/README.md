# `runtime/` — runtime C++ único

Es el **único** runtime C++ del repositorio: lo usan la semilla (`native-cpp/`),
el compilador de `compiler/`, `install.sh` (que lo publica tal cual en la
instalación) y todos los programas generados. No existen copias: la semilla se
compila con `-I<repo>` y resuelve `runtime/...` aquí mismo. Cualquier cambio se
hace en este directorio y no requiere regenerar la semilla, salvo que rompa
la API que usa el frontend generado (p. ej. `ets_compiler_host.hpp`).

Cabeceras `inline` (`namespace ets`) sin enlace separado: el código generado las
incluye directamente. Compilan con `-std=c++20 -pthread -fno-exceptions`. Linux
y macOS; no hay backend Windows/IOCP.

## Cabeceras

| Fichero | Qué aporta |
|---|---|
| `ets_runtime.hpp` | Umbrella + `Map<K,V>`/`Set<T>` (envoltorios sobre STL); facades estilo Node (`console`, `fs`, `path`, `process`, `JSON`); `print`/`write`/`printError`/`writeError` variádicos; `typeofOf<T>()`; helpers argv/imports. |
| `ets_string.hpp` | `concat(...)` fold-template, `numberToString` (`std::to_chars`), `length`, `substring`, `indexOf`, `trim`, etc. |
| `ets_async.hpp` | `Task<T>` (coroutine promise C++20), `EventLoop` (selector entre `PollEventLoop` y `LibuvEventLoop`), `CancellationToken/Source`, `syncWait`, `spawn`, `runBlocking`, `BlockingExecutor` (pool 2-4 hilos). |
| `ets_file.hpp` | `readFile/writeFile/appendFile/...` con overloads `Result<T>` y `out error`; versiones `*Async` (vía `runBlocking`) y `*Until` (deadline + cancellation). |
| `ets_net.hpp` | `listenTcp`/`acceptTcp`/`readTcp`/`writeTcp`/`closeTcp` no bloqueantes; `*Until` con timeout y `CancellationToken`. Backend unico: libuv (`UvFdAwaiter`/`UvCancellableFdAwaiter`, ver `libuv/`). |
| `libuv/` | Backend de `EventLoop` basado en libuv (unico backend, V29.3). Migración completa de poll(2) a libuv (PRs V25 #101-#117, V29 #156-#157). V25 Fase 4: el runtime se pre-compila a `.o` cacheados (`scripts/build-runtime.sh`). |
| `ets_tls.hpp` | `createTlsServer`/`acceptTls`/`readTls`/`writeTls`/`closeTls` sobre OpenSSL; TLS ≥ 1.2; encola solo si el programa usa tipos TLS. |
| `ets_io_uring.hpp` | Linux-only (`__NR_io_uring_*`), ring reusado por worker; usado por fs async cuando disponible, fallback POSIX. |
| `ets_syntax.hpp` | Validación sintáctica paralela con Tree-sitter; rechaza `throw`/`try`/`extends` (consistente con `Result<T>`-sin-excepciones). |
| `ets_process.hpp` | Sin uso desde el dialecto (la semilla aún lo compila): `compileCpp`, `runNativeProcess`, `sourceUsesTreeSitter`. |
| `ets_child_process.hpp` | API Node-style del dialecto: `child_process.spawn` con streams de stdin/stdout/stderr y eventos, además de `process.stdin/stdout/stderr`; libuv asíncrono. |
| `ets_ast.hpp` + `ast/*.hpp` | Header AST de Tree-sitter; expone `estaticTypedAstJson` / `estaticTypedAstRecords`. |

## Cómo se incluyen

El compilador bootstrap incorpora `runtime/ets_child_process.hpp` solo cuando el
programa usa `process.stdin/stdout/stderr` o `child_process.spawn`; `install.sh`
publica este mismo directorio. El runtime de procesos se apoya
en la instancia compartida de libuv.

El generador (`compiler/backend/cpp/generator.ts`) añade las cabeceras que necesita
cada unidad según los tipos y llamadas del IR, y el driver (`cppPlan` en
`compiler/driver/main.ts`) enlaza libuv, OpenSSL o libcurl solo si se usan.

## Núcleo de tipos

- **`ets::Result<T>`** (`ets_async.hpp:46-61`) — `std::optional<T>` + `std::string error`.
  Construido por `ok<T>()`, `err<T>()`.
- **`ets::Task<T>`** — coroutine wrapper (move-only, `[[nodiscard]]`).
- **`ets::Map<K,V>` / `ets::Set<T>`** — wrapper STL; `delete` se renombra a
  `removeKey` para esquivar la keyword de C++; el codegen mapea
  `node.method === "delete"` → `removeKey`.
- **`ets::CancellationToken/Source`** — `shared_ptr<atomic_bool>`; `cancel()`
  activa el bit y despierta el event loop.

## Decisiones de ABI

- `#pragma once` en todos.
- Funciones libres `inline`, singletons `inline thread_local` (`defaultEventLoop`,
  `ring`, `blockingExecutor`) → todo en cabecera, sin librerías.
- `[[nodiscard]]` en `Result`, `Task`; `[[noreturn]]` en `exitProcess`.
- El codegen referencia identificadores sin prefijo (`spawn`, `cancel`, `ok`,
  `err`, `sleep`, `acceptTcp`, …) gracias a los `using ets::...` en
  `ets_runtime.hpp:112-128`.
- io_uring se compila solo si `__linux__ && __NR_io_uring_setup && __NR_io_uring_enter`.

## Optimizaciones V26 sobre libuv (rendimiento)

Las optimizaciones del V26 (Alberto 2026-10-07) se entregan **sobre
libuv** (el único backend desde V29.3). No hay un reactor intermedio:

- **Cleanup event-driven** (V26.2): callbacks pushean a colas `*_to_reap_`;
  `runOne` ya no hace scans O(N) sobre timers/polls/detached. ~10% mejora en
  hot path; escala bien a N=10k polls.
- **Buffer pool reutilizable** (V26.3): `ets::BufferPool` thread_local con
  buckets de potencia-2. `readTcp()` lo usa. **Speedup 2.21x** medido en
  `benchmark_buffer_pool`.
- **accept4 + SOCK_NONBLOCK** (V26.4): `listenTcp` y `acceptTcp` usan
  `accept4(fd, NULL, NULL, SOCK_NONBLOCK | SOCK_CLOEXEC)` en Linux. 1 syscall
  en lugar de 2, sin race window.
- **MultiLoopRunner** (V26.5): `ets::MultiLoopRunner(n)` arranca n
  `LibuvEventLoop` en n threads, cada uno con su `run()`. API: `start()`,
  `stop()`, `join()`, `nextLoop()` round-robin. Validado en
  `runtime/libuv/tests/test_multi_loop.cpp`.

Más detalle en `docs/runtime-async-libuv.md`.

## Cómo añadir una función nueva al runtime (workflow paso a paso)

Esta sección documenta el camino que sigue una función desde "quiero
exponer `foo(x)` en el dialecto" hasta "el test e2e pasa verde". El
proceso se ha estabilizado tras el PR #183 (V30.10.1); antes había
pasos implícitos que solo conocían los commits previos.

### 1. Decide la capa

- **Función libre global**: p.ej. `length(s)`, `indexOf(s, needle, fromIndex)`.
  Va en `runtime/<área>.hpp` y se expone en el dialecto como
  `foo(args...)`.
- **Método de un tipo existente**: p.ej. `ets::Server::get(...)`,
  `ets::HttpResponse::status(...)`. Va como miembro de la clase en el
  header. El dialecto lo invoca con la sintaxis habitual
  (`server.get(...)`).
- **Tipo nuevo**: clase completa. Requiere además registrar su
  constructor en el type-checker.

### 2. Implementa en C++

- Función simple/inline: en `runtime/ets_<área>.hpp` (header-only).
- Función pesada o con estado: declara en `.hpp`, define en
  `runtime/ets_<área>.cpp`. El pre-compilado del runtime
  (`scripts/build-runtime.sh` y `scripts/postinstall.sh`) se encarga
  de generar `build/runtime_ets_<área>.o`.

Convenciones (V26+, válidas en todo el runtime):

- `namespace ets` en todo el código.
- Funciones libres `inline` en headers; clases/struct sin linkage
  externo salvo `.cpp` con `runtime_ets_<área>`.
- `[[nodiscard]]` en `Result`, `Task`, y todo lo que devuelve un valor
  que no debería ignorarse.
- Naming: snake_case en C++ (`http_param`), PascalCase en el dialecto
  (`http.param`). El `cpp-generator.ts` hace el mapping.
- Sin `throw` salvo en wrappers de terceros (httplib, OpenSSL). Si
  necesitas excepciones, el runner lo detectará por el include y
  añadirá `-fexceptions` (ver paso 5).

### 3. Expónla como librería `estatic:`

Declara la función en `runtime/lib/<módulo>.ts` con `@include` y `@cpp_native`
(#203); no hay que tocar `compiler/` ni regenerar la semilla:

```ts
@include("runtime/lib/fs.hpp")
@cpp_native("ets_fs_lib::exists") export function existsSync(path: string): boolean;
```

Actualiza las declaraciones del editor con `npm run generate:estatic-dts`.

### 4. Pruebas

- `compiler/ir/cpp.test.ts` para el comportamiento del programa compilado.
- `test/e2e/<área>/<caso>/` (`source.ts` y `expected.txt`) o `examples/`.

```bash
bash native-cpp/build-all.sh --out build/seed
export ESTATIC_SEED=$PWD/build/seed/etsc
npm run test:e2e
```

### 5. Workflow de PR

**Importante (lección V30.10.1)**: crea SIEMPRE la rama desde
`origin/main`, no desde una spike ya mergeada. Las spikes
mergeadas a main arrastran commits viejos y tu PR mostrará
conflictos al comparar contra main.

```bash
git fetch origin main
git checkout -b spike/vY-X-<slug> origin/main
# ...trabajo...
git add -A
git commit -m "V_Y.X: <resumen>"
git push -u origin spike/vY-X-<slug>
gh pr create --base main --head spike/vY-X-<slug> --title "..." --body "..."
```

Tras mergear, actualiza la memoria con el número de PR y un resumen
de una línea de lo que aporta.

### Bugs conocidos

- **`indexOf` member vs global** (V30.10.1 y anteriores): la tabla
  `STRING_METHODS` define `s.indexOf(needle, fromIndex)` con
  `paramTypes: ["string", "number"]`. Si el usuario escribe
  `s.indexOf(needle)` (sin `fromIndex`), el type-checker lo acepta
  con un warning implícito y el codegen pasa el segundo arg como
  basura. Workaround: usar la función global
  `indexOf(s, needle, 0)` con `fromIndex=0` explícito.
- **`Response` colisión con builtin**: el runtime tiene una clase
  `Response` con `status`/`header`/`send`/`json`. Si tu programa
  declara `class Response`, colisiona. Renombra a `HttpResponse` o
  similar. Aplica a cualquier nombre de tipo del runtime.
- **`const` local en arrow se marca como captura** (V30.10.1 fix):
  ya resuelto, pero si reaparece en otra rama, ver PR #183.
- **`listenTcp` es síncrono, no `Promise<Result<...>>`**: a
  diferencia de `acceptTcp`/`readTcp`/`writeTcp` que sí son
  async, `listenTcp` retorna `Result<TcpListener>` directamente.
  No le pongas `await`.
