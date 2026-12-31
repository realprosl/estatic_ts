# Estatic TS → C++ / WebAssembly

Compilador de **Estatic**, un lenguaje con sintaxis de TypeScript, tipado
estático y salida a **C++20** o **WebAssembly 1.0** (`--target wasm`). El
compilador (`etsc`) está escrito en el propio dialecto y no necesita Node.

Qué no se soporta: [`LIMITATIONS.md`](./LIMITATIONS.md).

## Documentación

| Documento | Contenido |
|---|---|
| [`INSTALL.md`](./INSTALL.md) | Instalación y trabajo con `etsc` |
| [`docs/TUTORIAL.md`](./docs/TUTORIAL.md) | El dialecto paso a paso |
| [`docs/node.md`](./docs/node.md) | Si vienes de Node o Bun |
| [`docs/README.md`](./docs/README.md) | Índice de guías |
| [`LIMITATIONS.md`](./LIMITATIONS.md) | Límites y fallos conocidos |
| [`PROJECT.md`](./PROJECT.md) | Guía para desarrollar el compilador |
| [`CHANGELOG.md`](./CHANGELOG.md) | Cambios por versión |

## Uso rápido

La instalación no usa Node. El compilador instalado `etsc` necesita `git`, el
toolchain C++20 y las bibliotecas de runtime que use tu programa (libuv,
OpenSSL…). Ver [INSTALL.md](./INSTALL.md).

### Instalar el compilador (una vez)

Sin clonar el repositorio, con una sola línea:

```bash
curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | sudo bash
```

Descarga lo mínimo en una carpeta temporal, instala con el compilador
precompilado (Linux x86_64 y macOS arm64; tarda unos segundos) y la borra.
Las opciones de `install.sh` van después de `bash -s --`, por ejemplo para
instalar en tu usuario, sin `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | bash -s -- --prefix "$HOME/.local"
```

Para actualizar: `etsc update` (la última versión) o `etsc update 1.77.0`
(una concreta; `--list` muestra las disponibles y `--dry-run` solo comprueba).
Ver [INSTALL.md](./INSTALL.md#actualizar). Después conviene
ejecutar `etsc update-types` en cada proyecto para refrescar
`types/estatic.d.ts`.

Desde un clon del repositorio (para desarrollar el compilador):

```bash
git clone --recurse-submodules https://github.com/realprosl/estatic_ts.git
cd estatic_ts
./install.sh
```

### Crear un proyecto nuevo

```bash
etsc init ~/mi-proyecto
cd ~/mi-proyecto
etsc build
etsc run
```

`etsc build` compila **sin optimizar**: para medir o repartir el ejecutable usa
`etsc build --release` (ver [Rendimiento](#rendimiento---release-number-e-i64)).

`init` nunca sobrescribe: si alguno de los archivos que crearía ya existe, no
crea nada. Para convertir en proyecto una carpeta que ya tiene su código en
`src/`, usa `--no-src`. Crea la configuración, `tsconfig.json`, `types/`,
`.gitignore` y `README.md`, y deja `src/` como está:

```bash
cd ~/mi-codigo
etsc init --no-src
```

La entrada por defecto es `src/main.ts` (`"entry"` en `estatic.config.json`).

El archivo canónico [`types/estatic.d.ts`](./types/estatic.d.ts) contiene las
declaraciones que usa el editor para los builtins registrados. Para actualizar
un proyecto creado con una versión anterior:

```bash
etsc update-types ~/mi-proyecto
```

Si el archivo anterior es diferente, se conserva primero como
`types/estatic.d.ts.bak`. `etsc init` copia exactamente la misma fuente
canónica y una prueba detecta builtins sin declaración de editor.

Las librerías del runtime (`estatic:math`, `estatic:fs`, `estatic:net`…) van en
otro archivo, [`types/estatic-modules.d.ts`](./types/estatic-modules.d.ts), con
un bloque `declare module "estatic:…"` por librería. Está separado porque
`types/estatic.d.ts` es un módulo (usa `declare global`) y en un módulo
TypeScript trata `declare module "x"` como una *augmentación*, no como una
declaración ambiental: solo en un archivo que sea script se resuelve
`import Math from "estatic:math"`. Ese archivo está generado desde
`runtime/lib/` (`npm run generate:estatic-dts`), así que sus declaraciones no
se quedan atrás cuando cambia una librería.

Para consultar la versión instalada:

```bash
etsc --version
etsc -v
# etsc 1.297.0 (v335)
```

El `estatic.config.json` generado por `etsc init` no requiere que listes `-luv`, `-lssl`,
etc. — el CLI detecta los backends que el programa usa (desde el IR)
y los añade solo.

### Compilar un ejemplo sin proyecto

```bash
etsc run examples/hello.ts
```

## Scripts y comandos

Todos los scripts del repositorio, qué hace cada uno y sus opciones. Se ejecutan
desde la raíz del repositorio. `--help` muestra la ayuda de los que la tienen.

### Instalación y semilla

| Script | Qué hace | Opciones |
|---|---|---|
| `./install.sh` | Instala `etsc` en `<prefix>/bin`. También se puede ejecutar sin clonar: `curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh \| bash -s -- [opciones]`. Descarga y usa la semilla y el compilador precompilados si coinciden con las fuentes; si no, los compila. No usa Node. | `--prefix DIR`, `--cxx CXX`, `--seed BIN` (reutiliza una semilla ya compilada), `--seed-only` (publica la semilla, sin compilar `compiler/`), `--force-seed` (recompila la semilla), `--force-compiler` / `--force-compile` (recompila el compilador de `compiler/`), `--force` (las dos), `--help` |
| `native-cpp/build-all.sh` | Construye la **semilla** (`native/etsc`, un compilador completo) desde `native-cpp/compiler/unity.cpp`, o copia la precompilada si coincide. | `--out DIR`, `--cxx CXX`, `--static`, `--force`, `--update-prebuilt` (CI), `--help` |
| `native-cpp/build-compiler.sh` | Construye el **compilador de `compiler/`** (generación 2, el `etsc` que se instala) con la semilla, o copia el precompilado si coincide. | `--seed DIR`, `--out BIN`, `--static`, `--force`, `--update-prebuilt` (CI), `--help` |
| `native-cpp/fetch-prebuilt.sh` | Descarga los precompilados de la rama `prebuilt` (clon `--depth 1` en un temporal) en `native-cpp/prebuilt/`. Nunca falla: sin red o sin rama, se compila. | `--remote NOMBRE\|URL`, `--branch RAMA`, `--help` |
| `native-cpp/regenerate.sh` | **Regenera la semilla** con el propio compilador: itera hasta que dos rondas emiten el mismo IR y C++ (punto fijo) y reescribe `native-cpp/compiler/unity.cpp`. Sin Node. | `--compiler ETSC`, `--cxx CXX`, `--max-rounds N`, `--help` |
| `compiler/native/progress.sh` | Utilidad de presentación (etiqueta animada, tiempos) que cargan los demás scripts. No se ejecuta sola. | — |

### Compilador ETS (desarrollo del self-hosting)

| Script | Qué hace | Opciones |
|---|---|---|
| `scripts/build-ets-compiler.sh` | Compila el compilador ETS: `stage1` con la semilla (`build/ets-compiler/etsc`) o `stage1`+`stage2` (`etsc-stage2`), con tiempos en `timings.tsv`. | `stage1` \| `stage2`; entorno `ESTATIC_ETS_OPTIMIZATION=-O1\|-O2\|-O3`, `ESTATIC_ETS_BUILD_DIR` |
| `scripts/check-ets-compiler.sh` | Prueba de humo de un compilador: compila y ejecuta un programa mínimo. | `[COMPILADOR]` (por defecto `build/ets-compiler/etsc`) |
| `scripts/selfhost-ir-frontend.sh` | Adaptador que usa el CI: expone el compilador autoalojado con el protocolo fuente→IR JSON de los fixtures. | entorno `ESTATIC_SELFHOST_COMPILER` |
| `scripts/ci-tests.mjs` | Elige los tests de la CI rápida según las rutas tocadas y los reparte en shards. La CI completa (toda la suite, e2e, instalación, punto fijo y binarios) se lanza con la etiqueta `ci-completa` en la PR, a mano, en main y cada noche. | `--full`, `--changed FICHERO`, `--shards N` |

### Dependencias nativas (en `build/libs/` y `build/tools/`)

| Script | Qué hace | Opciones |
|---|---|---|
| `scripts/build-runtime-deps.sh` | Descarga y compila en estático `zlib`, `libuuid`, `OpenSSL`, `libuv`, `libcurl` y `Drogon` según `scripts/runtime-deps.versions`. | `--out DIR`, `--only DEP`, `--list`, `--cxx CXX` |
| `scripts/build-tree-sitter.sh` | Compila los objetos C de Tree-sitter (runtime y gramática), sin CMake. | `[DIR_SALIDA] [CXX]` |
| `scripts/build-ast-dump.sh` | Construye `build/tools/ets-ast-dump`, para inspeccionar el AST de un fichero. | `[DIR_SALIDA] [CXX]` |
| `scripts/regenerate-tree-sitter.sh` | Regenera la gramática Tree-sitter de los editores desde la vendorizada. | — |
| `scripts/postinstall.sh` | Se ejecuta tras `npm install`: comprueba que están las librerías del sistema que usa el runtime. | — |

### Pruebas, ejemplos y benchmarks

| Script | Qué hace | Opciones |
|---|---|---|
| `scripts/check-http-limits.sh` | Regresión de límites HTTP del runtime. | argumentos del test |
| `scripts/check-http-routing.sh` | Regresión del enrutado HTTP del runtime. | — |
| `scripts/check-memory.sh` | Auditoría de memoria del runtime con ASan/UBSan (sin libuv ni Drogon). | — |
| `test/strong/run.sh` | Compila y ejecuta los proyectos de `test/strong/` y compara su salida. | — |
| `test/apps/todo/run.sh` | Prueba del CLI `todo` de ejemplo (varios procesos). | — |
| `examples/notification-app/run.sh` | Compila y ejecuta el ejemplo y compara con `expected.txt`. | entorno `ETSC` (compilador) |
| `examples/todo-project/run.sh` | Compila el ejemplo multi-módulo con `src/` y lo ejecuta. | — |
| `benchmarks/all/run-benchmarks.sh`, `benchmarks/match/run-benchmarks.sh` | Comparan el C++ generado con C++ escrito a mano (`benchmarks/compare.py`; el ratio descuenta el arranque). | — |
| `runtime/libuv/tests/tls/generate_test_certs.sh` | Genera certificados autofirmados para las pruebas TLS. | `[DIR_SALIDA]` |

Más detalle de los scripts de `scripts/` en [`scripts/README.md`](scripts/README.md) y
de la semilla en [`native-cpp/README.md`](native-cpp/README.md).

## Mensajes de error

`etsc` presenta los errores al estilo de `rustc`: código, `fichero:línea:columna`,
la línea de código con el tramo subrayado, y una ayuda cuando la hay.

```
error[E2001]: No existe 'cont' en este ámbito
 --> src/main.ts:2:7
  |
2 | print(cont);
  |       ^^^^
  |
  = ayuda: ¿querías decir 'count'?

error: no se pudo compilar por un error
```

- `etsc --explain E3003` explica un código con más detalle.
- `etsc --fix src/main.ts` aplica automáticamente los arreglos seguros sugeridos por el compilador (cambiar `const` por `let`, añadir `async`, añadir imports faltantes…); `--dry-run` solo previsualiza el diff y `--unsafe` incluye sugerencias menos estrictas. Los diagnósticos muestran líneas de contexto, spans multilínea, diffs de tipos y líneas de tiempo de moves/préstamos.
- `etsc --max-errors N` limita los errores impresos (`0` muestra todos; por defecto `15`).
- `ESTC_LANG=en etsc build` muestra los mensajes en inglés (por defecto, español).
- Sin terminal, o con `NO_COLOR`, no se usan colores.
- La etiqueta de cada paso (`[install]`, `[update]`, `[build]`, `[etsc]`…) es el indicador de progreso. En un terminal con color un destello morado la recorre de izquierda a derecha y vuelta (como el Coche Fantástico) mientras el paso trabaja; al terminar queda verde si salió bien o roja si falló, sin marca aparte. Sin color (tubería, CI, `NO_COLOR`, `--no-progress`) no hay animación y la marca `✓`/`!`/`✗` se queda, con la duración. Sin mascota. El instalador no muestra la salida de git al descargar los submódulos (solo si falla).
- `etsc --check --format json src/main.ts` da los diagnósticos en JSON para el LSP:
  un objeto por fichero, con rangos de LSP (desde 0, en UTF-16). Con
  `--stdin-file <ruta>` analiza el texto sin guardar que llega por stdin.

Los textos están en `messages/<idioma>.json` (se instalan en
`<prefix>/lib/estc/<versión>/messages/`). Cada entrada tiene `mensaje`,
`ayuda`, `nota` y `explicacion`, con huecos `{nombre}` que rellena el
compilador. Una entrada `CÓDIGO/variante` (p. ej. `E2001/sugerencia`) cubre
una forma concreta del error. Para añadir un idioma basta con copiar
`messages/es.json` a `messages/<código>.json` y traducir los textos; lo que
falte se muestra en español. Los mensajes que todavía no están en el
catálogo se muestran con el texto en español que escribe cada fase.

## Rendimiento: `--release`, `number` e `i64`

### Compila con `--release`

Por defecto `build` y `run` usan `-O0`: compilan antes, pero el ejecutable puede
ser **cientos de veces más lento** en código de cálculo. `--release` añade
`compiler.releaseFlags` (`-O2` si no hay):

```bash
etsc build --release
etsc run --release
```

### Comprobación de rango en bucles contados (seguro, sin flag)

Un bucle `for (let j: i64 = j0; j < B; j = j + 1)` sin llamadas, sin `push`/`pop`
ni asignaciones de arrays, cuyos índices son `invariante` o `invariante + j`
(`a[i * n + j]`), recorre un intervalo de índices que se conoce al entrar. etsc
lo comprueba **una vez** antes del bucle (con aritmética que detecta desbordes):
si cabe en el array, el bucle se ejecuta en una copia sin comprobación por
acceso (que GCC vectoriza); si no, se ejecuta la copia de siempre y un índice
fuera de rango aborta igual que antes. Las funciones con esos bucles se
compilan con `-O3` aunque el resto vaya con `-O2`. Cualquier bucle que no
encaje en el patrón queda como estaba.

#### Índices `number` sin coma flotante

Con `number` (no `i64`) el patrón anterior también aplica: una global `number`
que solo usa una función (típicamente el código de primer nivel de su módulo) y
solo recibe enteros pasa a `i64` como las variables locales, y `a[i * n + j]`,
`+`, `-` o `*` cuyo resultado solo se usa como índice de un array se calculan en
`i64` con saturación (si no cabe, el índice sale enorme y el acceso aborta, como
ya hacía el `double`). Si el producto se usa como valor (`t = t + i * n`) sigue
en `double`. Un índice calculado con intermedios por encima de 2^53 no es válido
en ningún caso, y aborta.

### `--unchecked`: sin comprobación de rango

Cada acceso `a[i]` comprueba que `i` esté dentro del array y aborta si no. Esa
comprobación impide que el compilador de C++ vectorice los bucles numéricos
(matmul 400²: 0,047 s con comprobación, 0,021 s sin ella, igual que C++).
`--unchecked` la quita y, con `--release`, compila con `-O3`:

```bash
etsc build --release --unchecked
```

Con `--unchecked`, un índice fuera de rango es **comportamiento indefinido**
(lee o escribe fuera del array, sin aviso). Úsalo solo en programas probados.
`s[i]` sobre strings no cambia.

### `--tree`: binarios más pequeños

`--tree` quita del binario todo lo que el programa no puede usar: funciones,
métodos de interfaz que nadie llama, globales que nadie lee (también las
`const f = () => …`) y las partes del runtime que no hacen falta.

```bash
etsc build --release --tree
```

| Programa (`--release`, Linux x86_64) | Sin `--tree` | Con `--tree` |
|---|---|---|
| `print("hola")` | 32 KB | 14 KB |
| Programa mínimo con easy-tui 0.4.0 | 1,98 MB | 265 KB |

Los inicializadores con efectos se ejecutan siempre y, con `--shared`, las
funciones `@dlexport` se conservan. El programa se compila como una sola unidad:
los pequeños y medianos tardan menos, pero uno muy grande tarda más, así que es
una opción para la versión final. También se activa con
`"compiler": { "tree": true }`. El binario no lleva símbolos de depuración.

### `--explain-perf`: qué copias se pueden evitar

Comprueba el programa y lista los valores grandes que se copian al llamar a una
función que solo los lee, de la copia más cara a la más barata:

```text
$ etsc main.ts --explain-perf
main.ts:10:54: items se copia entero al llamar a suma, en cada vuelta del bucle (Item[])
    arreglo: suma solo lee xs; decláralo xs: constRef<Item[]> en main.ts:3:15
```

No cambia nada por su cuenta. El último uso de una variable no sale: el
compilador ya lo mueve sin copiar.

Si `etsc build` no va a optimizar, avisa por stderr
(`compilando sin optimizar; usa --release`). No avisa con `--release`, con un
nivel de optimización en `compiler.flags` o `--cxx-flag` (`-O1`, `-O2`…), con
`--no-progress`, ni con `run` o `watch`.

### `W4001`: cambios que se pierden en una copia

Los objetos y los arrays se copian; en Node se comparten. Si modificas una copia y nadie
vuelve a leer ese cambio, el compilador avisa y explica cómo llegar al original (`ref<T>`,
`lista[i].campo = …` o `rc<T>`). No impide compilar, y no avisa del código de las
dependencias. Ver `etsc --explain W4001`.

### `--auto-ref`: quitar esas copias sin tocar el código

Pasa por referencia los argumentos que la función solo lee, cuando está demostrado que nadie
modifica el original durante la llamada. El resultado del programa no cambia. También con
`"compiler": { "autoRef": true }`. Las condiciones están en [`compiler/CLI.md`](./compiler/CLI.md).

### `number` (double) frente a `i64`

| | `number` | `i64` |
|---|---|---|
| Qué es | Coma flotante de 64 bits (`double`), como en TypeScript | Entero con signo de 64 bits (`int64_t`) |
| Enteros exactos | Hasta ±2^53 | Todo el rango de 64 bits |
| `7 / 2` | `3.5` | `3` (descarta la parte decimal) |

```typescript
const a: number = 9007199254740993;  // 9007199254740992: se redondea
const b: i64 = 9007199254740993;     // 9007199254740993
let n: i64 = 7;
print(n / 2);                        // 3
print(i64(3.9));                     // 3: conversión explícita desde number
```

Para contadores, índices grandes y aritmética entera intensiva (sobre todo `/`
y `%`) usa `i64`; para decimales, `number`. El compilador ya usa enteros en
algunas variables `number` cuando puede demostrar que no cambia el resultado,
pero no en todas. Como referencia, un bucle de Collatz hasta un millón con
`--release` tardó alrededor de 1,2 s con `number` y 0,6 s con `i64`; sin
`--release`, cerca de minuto y medio en ambos casos. Mide siempre con
`--release`.

El editor (`types/estatic.d.ts`) declara `i64` como alias de `number`, así que
solo `etsc` distingue los dos.

## Compilación incremental y cachés

`etsc build` / `etsc run` solo rehacen lo que ha cambiado:

| Caché | Dónde | Qué evita |
|---|---|---|
| Huella de entradas | `.build/cache/build-fingerprint` | Si fuentes, configuración, argumentos, `etsc`, runtime y g++ no cambian, no se analiza ni se compila. |
| Objetos del programa (uno por módulo, #178) | `.build/cache/objects/program-*.o` | El C++ se genera como una cabecera común (`program.hpp`: tipos, prototipos y globales) y una unidad por módulo fuente, en `<salida>.cpp.units/`. Cada unidad se compila aparte y en paralelo. Si cambias el cuerpo de una función sin tocar tipos ni firmas, solo se recompila la unidad de su módulo y se vuelve a enlazar; si cambia la cabecera, se recompilan todas. Los nombres C++ son estables (`ir_f_calc_c478da57d3b7`: nombre + hash de la identidad del símbolo, no su posición), así que añadir o quitar funciones en un módulo no cambia el texto de las demás unidades. `--unity` compila el programa como un único `.cpp`. |
| Runtime y librerías `estatic:` | `<prefix>/lib/estc/<versión>/build/objects` (lo crea `install.sh`) y `~/.cache/estc/objects` | Los `.cpp` del runtime (libuv, red, HTTP, regex) y las unidades de las librerías `estatic:*` y del preludio se compilan una vez al instalar y luego solo se enlazan (#447, #450): de las librerías se generan todas sus funciones, no solo las que usa el programa, para que su objeto valga para cualquiera. |
| Cabecera precompilada | `<instalación>/build/pch`, si no `~/.cache/estc/pch` | Del runtime, la misma para todos los proyectos (#450): una base y otra con asincronía. `install.sh` deja las dos hechas; si faltan o cambian los flags, se crean la primera vez. Se guardan las 5 más recientes. |

- `incremental.enabled: false` en `estatic.config.json` lo desactiva todo.
- `ESTC_OBJECT_CACHE=<dir>` cambia la caché de usuario; `ESTC_OBJECT_CACHE=off` la desactiva.
- Un objeto dañado en la caché se detecta al enlazar y se recompila.

## Configuración del proyecto

`estatic.config.ts` centraliza la entrada, roots y aliases de módulos, salidas y compilación nativa directa. No utiliza CMake.

```typescript

export default {
  entry: "src/main.ts",
  moduleRoots: ["src", "packages"],
  aliases: { "@core": "src/core" },
  output: { cpp: "build/app.cpp", binary: "build/app" },
  compiler: {
    enabled: true,
    command: "clang++", // También g++ u otro compilador C++20.
    flags: ["-std=c++20", "-O3", "-march=native", "-flto", "-pthread", "-fno-exceptions", "-ffunction-sections", "-fdata-sections"],
    linkFlags: ["-Wl,--gc-sections", "-Wl,--as-needed", "-s"]
  },
  incremental: {
    enabled: true,
    cacheDirectory: "build/.estatic/cache",
    generatedDirectory: "build/.estatic/generated"
  },
  logging: {
    enabled: true,
    file: "build/.estatic/transpiler-report.json",
    level: "debug"
  }
} satisfies EstaticConfig;
```

Sin argumentos, el CLI localiza la configuración y, si `compiler.enabled` es `true`, genera C++ y ejecuta directamente el compilador indicado:

```bash
etsc build
etsc build --config otra.config.json
etsc build --config otra.config.json --unity
```

`--unity` genera un único `.cpp`, útil para depurar. En release, el enlazador
descarta secciones y bibliotecas no usadas.

## Librerías: `etsc install`

```bash
etsc install sqlite                                         # busca en github.com/estatic-lib/sqlite
etsc install webview 0.1.0                                  # etiqueta v0.1.0 (o rama) en estatic-lib
etsc install https://github.com/usuario/mi-libreria 1.2.0   # etiqueta v1.2.0 (o 1.2.0, o una rama)
etsc install https://gitlab.com/usuario/otra                # sin versión: la última vX.Y.Z (o main)
etsc install https://github.com/usuario/comun 2.0.0 -g      # en la carpeta global
etsc install                                                # descarga lo que falte (otra máquina, CI)
```

Un nombre corto (`sqlite`, `webview`, `raylib`, `whatsapp`…) se resuelve en la organización
oficial [`github.com/estatic-lib/<nombre>`](https://github.com/estatic-lib) (y `propietario/repo`
en GitHub). También vale cualquier servidor git (GitHub, GitLab, Gitea, propio, `file://`). La
librería se descarga en `.build/deps/<nombre>@<versión>/` del proyecto o, con
`-g`/`--global`, en `~/.local/share/estatic/deps/` (`$XDG_DATA_HOME`), y se
apunta en `estatic.config.json`:

```json
"aliases": { "mi-libreria": "./.build/deps/mi-libreria@v1.2.0" },
"dependencies": {
  "mi-libreria": { "url": "https://github.com/usuario/mi-libreria", "version": "v1.2.0", "commit": "…", "global": false }
}
```

- **Sin punto de entrada:** una librería se importa módulo a módulo:
  `import { parse } from "mi-libreria/parser"`. Solo se compilan los módulos
  importados.
- **Su `estatic.config.json`:** da el nombre (`name`; si no, el de la URL), sus
  alias internos (rutas relativas a su carpeta; solo valen para sus propios
  ficheros, así que dos librerías pueden usar el mismo nombre de alias) y sus
  `linkFlags` / `linkLibraries`, que se añaden al enlazar el proyecto.
- **Sus dependencias:** las `dependencies` de la librería se instalan también y
  se apuntan en el proyecto con `"indirect": true`. Una sola versión por nombre:
  manda la instalada directamente; entre indirectas, la más alta (con aviso).
- **Compilada una vez:** cada librería tiene su propia cabecera C++
  (`lib_<nombre>_<hash>.hpp`, solo sus tipos, prototipos y globales) y sus
  unidades no incluyen `program.hpp`. Sus `.o` se guardan en
  `<librería>/.estatic-cache/objects/` con una clave que solo depende de su
  cabecera, su C++, el compilador y los flags: cambiar tu proyecto no la
  recompila y, instalada con `-g`, la comparten todos tus proyectos. (Si la usas
  con tipos tuyos, p. ej. `Pila<MiClase>` o una interfaz que implementan tus
  clases, esa parte cambia con tu proyecto y se recompila, como en C++.)
- **Editor:** en cada `build`, `run` y `--check` los alias se copian a
  `compilerOptions.paths` de `tsconfig.json` (`"mi-libreria/*"`), conservando
  los `paths` escritos a mano y sin tocar el archivo si no cambia nada.
- La ruta absoluta es de esta máquina: en otra, `etsc install` sin argumentos
  vuelve a descargar desde `url` + `version` y reescribe el alias. Si falta una
  descarga, `etsc build` lo dice. Nunca se ejecuta código de la librería al
  instalarla.

### Crear una librería

```bash
etsc init lib mi-libreria
```

```
mi-libreria/
├── estatic.config.json   name, aliases internos, dependencies, linkFlags
├── tsconfig.json
├── saludo.ts             público: import { saludar } from "mi-libreria/saludo"
├── internal/formato.ts   interno (alias @interno)
├── types/estatic.d.ts
├── types/estatic-modules.d.ts
├── README.md
└── .gitignore            .build/ y build/
```

La raíz del repositorio es la raíz de los imports y no hay punto de entrada.
Las dependencias de la librería van en su `dependencies` (`{ "url", "version" }`)
y se importan por su nombre. Cada versión es una etiqueta git:
`git tag v0.1.0 && git push --tags`. No subas `.build/` ni rutas absolutas.

## Lenguaje

Tipos de TypeScript con comprobación estática (incluidos genéricos, uniones,
`keyof`, condicionales, mapped y plantillas), `bigint` y enteros con tamaño (`i64`…).
Clases por valor (y herencia con `--inheritance`), interfaces estructurales con `extends`,
closures, `function*`, `async`/`await`, `switch`, `match`, `do…while`, `using`,
destructuring (incluidos `for…of`/`for…in`/`for await` con o sin `const`/`let`),
template literals y metaprogramación en compilación (`comptime`, `if comptime (…)`,
`@derive(…)`, `@etsgen` y [`estatic:meta`](./docs/meta.md), además de
[`estatic:test`](./docs/test.md) para pruebas nativas). Guía: [`docs/TUTORIAL.md`](./docs/TUTORIAL.md).

```typescript
interface Named { name(): string; }
class User {
  constructor(public id: string) {}
  name(): string { return this.id; }
}
function show(value: Named): void { print(value.name()); }
show(new User("ana"));
```

## Valores que pueden faltar: `T | undefined`

Como en TypeScript, un valor que puede no existir se escribe `T | undefined`. Por
debajo es un `Optional<T>` (`std::optional` en C++): no hay valor especial ni
excepciones.

```ts
let x: number | undefined;            // empieza sin valor
x = 5;                                // se asigna un number sin más
if (x !== undefined) print(x + 1);    // dentro del if, x es number
function buscar(n: number): string | undefined { return n > 0 ? "sí" : undefined; }
print(buscar(-1) ?? "nada");          // ?? da el valor por defecto
function f(a: number, b?: number): number { return b === undefined ? a : a + b; }
```

- `===` y `!==` son `==` y `!=` (el dialecto no convierte tipos al comparar).
- Solo un `T | undefined` se compara con `undefined`; fuera de la comprobación
  sigue siendo `T | undefined` y el checker exige comprobarlo (o usar `??`).
- Una variable sin valor inicial solo puede ser `T | undefined`.
- Los errores con motivo (leer un fichero, parsear) siguen yendo por `Result<T, E>`.

## Tipos objeto: `{ a: T; b?: U }`

Un tipo objeto se puede escribir en el sitio, como en TypeScript: en variables,
parámetros, retornos, arrays y alias (`type Punto = { x: number; y?: number }`).

```ts
function suma(p: { x: number; y?: number }): number { return p.x + (p.y ?? 0); }
suma({ x: 1 }); suma({ x: 1, y: 2 });
const lista: { n: string; v: number }[] = [{ n: "a", v: 1 }];
```

- Cada forma (nombres y tipos de los campos, sin importar el orden) es un struct
  con nombre (`__Obj_x_y_<hash>`), y la misma forma se reutiliza en el módulo.
- Un campo opcional (`b?: T`) es `T | undefined`, también en las interfaces.
- Un literal sin tipo (`const p = { x: 1, nombre: "a" }`) deduce su forma;
  dos literales con los mismos campos y tipos comparten tipo
  (`[{ v: 1 }, { v: 2 }]` es un array).
- Parámetros desestructurados, con valores por defecto que se aplican en la
  función cuando el campo llega vacío:

```ts
function crear({ nombre, edad = 18 }: { nombre: string; edad?: number } = { nombre: "anon" }): string { ... }
crear({ nombre: "Ana" }); crear();
function opciones({ a = 1, b = "x" }): void {}    // sin anotación: campos opcionales con el tipo del valor
const { a, b = "def" } = objeto;                 // también en declaraciones
```

- Patrones anidados (`const { dir: { ciudad = "Madrid" } } = u`, también en
  parámetros y en `for...of`), resto de array (`const [a, ...resto] = xs`, que
  es `xs.slice(1)`) y huecos (`const [, b] = xs`). Dentro de un patrón,
  `{ a: { ... } }` y `{ a: [ ... ] }` son patrones anidados, como en
  TypeScript.
- Un objeto con campos de más que viene de una variable se acepta donde se
  pide una forma con menos campos; en un literal escrito en el sitio, un campo
  de más es un error, como en TypeScript.

### Tipos derivados: `Partial`, `Required`, `Pick`, `Omit` y resto de objeto

```ts
interface User { name: string; age: number; email?: string }
const borrador: Partial<User> = { age: 3 };            // todos los campos opcionales
const lleno: Required<User> = { name: "B", age: 2, email: "e" };
const corto: Pick<User, "name" | "age"> = { name: "C", age: 9 };
const sinEmail: Omit<User, "email"> = { name: "D", age: 1 };
const { name, ...resto }: User = u;                    // resto: Omit<User, "name">
function f({ age, ...otros }: User) { ... }
```

- Cada tipo derivado es un struct con nombre (`__Partial_User_<hash>`…), con
  los campos de la fuente y sus mismos tipos. La fuente puede ser una interfaz,
  una clase (sus campos), un tipo objeto con nombre, un alias, un tipo importado,
  una instancia genérica (`Partial<Box<number>>`) u otro tipo derivado
  (`Partial<Pick<User, "name">>`).
- Las claves de `Pick`/`Omit` son literales de string (`"a" | "b"`); una
  clave que no existe en `Pick` es un error.
- El resto de objeto es una copia con los campos que no nombra el patrón, y
  necesita el tipo de la fuente: la anotación de la declaración o del
  parámetro (`const { a, ...resto }: T = …`). Sin ella, error de compilación.

### `Record<K, V>` y `Object.keys/values/entries`

```ts
const edades: Record<string, number> = { ana: 30, luis: 25 };
edades["eva"] = 41;                          // set
const e: number | undefined = edades["ana"]; // get: V | undefined
if ("ana" in edades) delete edades["ana"];
for (const k in edades) { ... }               // orden de inserción
const xy: Record<"x" | "y", number> = { x: 1, y: 2 };   // struct { x; y }
Object.keys(edades); Object.values(xy); Object.entries(p);
```

- Con claves abiertas (`Record<string, V>`, `Record<number, V>`) es un `Map`
  ordenado: `r[k]` es `V | undefined` (como `noUncheckedIndexedAccess`), así
  que `r[k] += 1` es un error; se escribe `r[k] = (r[k] ?? 0) + 1`.
- Con una unión de literales (`Record<"x" | "y", V>`) es un struct con esos
  campos.
- `Object.keys/values/entries` sirven para un Record (orden de inserción) y
  para objetos con campos (orden de declaración); `values` y `entries` piden que
  todos los campos tengan el mismo tipo.

## Métodos de `string`

Mismas firmas que en TypeScript, argumentos opcionales incluidos:

```ts
const s = "hola mundo";
s.indexOf("o", 2);        // 9       s.lastIndexOf("o", 5);  // 1
s.slice(5);               // "mundo" s.substring(5); s.substr(-5);
s.split("", 3);           // ["h", "o", "l"]
s.startsWith("mundo", 5); // true    s.endsWith("hola", 4);  // true
s.at(-1) ?? "";           // "o"     (at y codePointAt dan T | undefined)
s.concat("!", "?");       // "hola mundo!?"
"7".padStart(3);          // "  7"
String(42); String(true); String.fromCharCode(72, 105); String.fromCodePoint(241);
```

También `charAt`, `charCodeAt`, `includes`, `trim`/`trimStart`/`trimEnd`
(y los alias `trimLeft`/`trimRight`), `toUpperCase`, `toLowerCase`, `repeat`,
`padEnd`, `replace`, `replaceAll` y `localeCompare`.

- Los índices cuentan bytes UTF-8, no unidades UTF-16 como en JavaScript: en
  texto ASCII coinciden. `charCodeAt` fuera de rango da `NaN`.
- Aún falta `normalize` (los métodos con `RegExp` —`match`, `matchAll`, `search`,
  `replace` y `split`— sí están soportados; ver [RegExp](#estaticregexp-y-literales-regex)).

## Métodos de `Array`

Mismas firmas que en TypeScript. Los callbacks reciben `(valor)` o `(valor, índice)`:

```ts
let a: number[] = [3, 1, 2];
a.reduce((s: number, x: number): number => s + x);       // 6 (sin valor inicial)
a.reduce((s: string, x: number): string => s + x, "r");  // "r312"
a.reduceRight((s: number, x: number): number => s - x);  // -2
a.map((x: number, i: number): number => x * i);          // [0, 1, 4]
a.at(-1) ?? 0;                 // 2   (at, find, findLast, pop y shift dan T | undefined)
a.indexOf(2); a.lastIndexOf(3, -1); a.includes(3, 1);
a.findIndex(...); a.findLast(...); a.findLastIndex(...);
a.push(4, 5);                  // 5: push y unshift devuelven la nueva longitud
a.pop(); a.shift(); a.unshift(0);
a.join(); [true, false].join("|");   // join con cualquier tipo de elemento
a.toSorted(); a.toReversed(); a.with(0, 9);   // copias
a.reverse(); a.fill(7, 1, -1);                // modifican el array
a.splice(1, 2, 9, 8);          // quita y devuelve los 2 elementos; toSpliced(...) sobre una copia
[[1], [2, 3]].flat();          // [1, 2, 3]; flat(2), flat(3)... con profundidad literal
a.keys(); a.values(); a.entries();   // arrays: sirven en for...of y en Array.from
Array.isArray(a); Array.of(1, 2); Array.from("ab"); Array.from(set, (x, i) => x * i);
```

`print` y `console.log` muestran arrays, tuplas, `Map`, `Set` y `T | undefined`
como Node (`util.inspect`): `[ 1, 2, 3 ]`, `[ 'a', "it's" ]`,
`Map(1) { 'a' => 1 }`, `Set(2) { 1, 2 }`; en una línea si cabe en 80 columnas,
en columnas con más de 6 elementos, hasta 100 elementos y profundidad 2. Si el
argumento es un array literal de constantes (enteros, strings, booleanos) y cabe
en una línea, el texto se genera ya al compilar.

- `reduce` sin valor inicial sobre un array vacío, o `with` fuera de rango,
  terminan el programa con el mismo mensaje que lanzaría JavaScript (`TypeError`
  / `RangeError`): el dialecto no tiene excepciones.
- `sort()` y `toSorted()` sin comparador ordenan números por valor (JavaScript
  los ordena como texto).  Los `NaN` quedan al final y `-0` y `+0` se tratan como iguales.
- En `Map` y `Set` las claves `number` se comparan como `SameValueZero` de
  JavaScript: `NaN` es igual a `NaN` y `-0` a `+0`.
- `sort(cmp)` y `toSorted(cmp)` son estables, como en JavaScript. Con un
  comparador inconsistente (`() => -1`) queda alguna permutación de los
  elementos, sin comportamiento indefinido.
- `keys()`, `values()` y `entries()` devuelven arrays, no iteradores (no hay
  `.next()`); `print(a.keys())` muestra el array. Se puede desestructurar en
  `for (const [i, x] of a.entries())`.

## `estatic:process`

```ts
import process from "estatic:process";
process.argv;               // string[]: [ejecutable, programa, ...argumentos]
process.argc;               // process.argv.length
process.env["HOME"] ?? "";  // Record<string, string>
process.platform;           // "linux" | "darwin" | "win32"
process.pid; process.cwd(); process.exit(1);
process.stdin.on("data", (chunk: string): void => { ... });
process.stdout.write("hola\n"); process.stderr.write("error\n");
```

- Son bindings al runtime de siempre (`runtime/lib/process.hpp`). `process` no
  es global en los programas: se importa (#292). El builtin global se mantiene
  mientras `compiler/` lo use; se retirará al regenerar la semilla.
## `estatic:path`

```ts
import path, { join, resolve, relative } from "estatic:path";
path.join("a", "b/../c");          // "a/c"
resolve("x");                      // directorio actual + "/x"
relative("/a/b/c", "/a/d");        // "../../d"
path.parse("/home/u/f.txt");       // { root, dir, base, ext, name }
path.dirname(p); path.basename(p, ".ts"); path.extname(p); path.normalize(p);
path.isAbsolute(p); path.format(partes); path.sep; path.delimiter;
```

- Es `path.posix` de Node escrito en Estatic, con el mismo algoritmo y los
  mismos resultados (comparado con Node). Solo `resolve` pregunta el
  directorio actual al runtime. El builtin global `path` se mantiene mientras
  `compiler/` lo use (#292).
## `estatic:fs`

```ts
import fs, { readFileSync, readFile } from "estatic:fs";
const texto = readFileSync("a.txt");              // Result<string, Error>
if (texto.isOk()) print(texto.value());
const r = await fs.readFile("a.txt");             // async sobre libuv
fs.writeFileSync("b.txt", "hola"); fs.appendFileSync("b.txt", "!");
fs.copyFileSync(a, b); fs.renameSync(a, b); fs.unlinkSync(a); fs.existsSync(a);
fs.mkdirSync("dir/sub", { recursive: true }); fs.readdirSync("dir");
fs.rmSync("dir", { recursive: true });
const st = fs.statSync("b.txt");                  // Result<Stats, Error>
// st.value().isFile(), isDirectory(), size, mtimeMs
```

- Es la API de `fs` de Node sin excepciones: lo que en Node lanza aquí
  devuelve `Result<T, Error>`. Las versiones async (`readFile`, `writeFile`,
  `appendFile`, `copyFile`, `rename`, `unlink`) devuelven
  `Promise<Result<T, Error>>`.
- Son bindings al runtime de siempre (`runtime/ets_file.hpp`) más
  `std::filesystem` para directorios y `stat` (`runtime/lib/fs.hpp`). El
  builtin global `fs` se mantiene mientras `compiler/` lo use (#292).
## `estatic:net` y `estatic:dns`

```ts
import net from "estatic:net";
import dns from "estatic:dns";
const ip = await dns.lookup("localhost");            // Result<string, Error>
const servidor = net.listen(8080, "127.0.0.1");      // Result<Server, Error>
const cliente = await net.connect(8080, "127.0.0.1"); // Result<Socket, Error>
const socket = await servidor.value().accept();      // Result<Socket, Error>
await cliente.value().write("hola");                 // Result<number, Error>
const datos = await socket.value().read();           // Result<string, Error> ("" al cerrar)
socket.value().end(); servidor.value().close();
```

- TCP con promesas en vez de eventos, sin excepciones. Son bindings al
  runtime de siempre (`runtime/ets_net.hpp`, sobre libuv) más `connect` async
  (`runtime/lib/net.hpp`). `dns.lookup` devuelve la primera IPv4.
## `estatic:tls`

```ts
import tls from "estatic:tls";
const creado = tls.createServer({ cert: "cert.pem", key: "key.pem" });  // Result<TlsServer, Error>
const servidor = creado.value();
servidor.listen(8443, "127.0.0.1");                 // Result<boolean, Error>
const socket = await servidor.accept();             // Result<TlsSocket, Error>
const datos = await socket.value().read();          // Result<string, Error>
await socket.value().write("hola"); socket.value().end(); servidor.close();
```

- Cliente: `await tls.connect(443, "example.com", { timeout: 5000 })` da un `Result<TlsSocket, Error>`. Comprueba
  el certificado con las autoridades del sistema, las de `SSL_CERT_FILE` o las de la opción `ca`.
- Servidor TLS (OpenSSL, TLS 1.2 o superior) sobre el bucle de eventos,
  bindings a `runtime/ets_tls.hpp`. `accept`, `read` y `write` admiten un plazo
  en milisegundos; por defecto, sin límite práctico. Solo los programas que lo
  importan enlazan OpenSSL.

## `estatic:crypto`

```ts
import { randomBytes, sha256, hmacSha256, aesGcmEncrypt, aesGcmDecrypt, toHex } from "estatic:crypto";
const clave = randomBytes(32);
const iv = randomBytes(12);                          // uno distinto cada vez
const cerrado = aesGcmEncrypt(clave, iv, "hola");    // Result<string, string>
const abierto = aesGcmDecrypt(clave, iv, cerrado.value());  // error si lo han tocado
print(toHex(sha256("abc")));
```

- Los datos binarios van en `string`, que son bytes. `toHex`, `toBase64` y sus inversas los
  convierten; `fromBytes([0, 255])` hace un string con esos bytes.
- Hashes y HMAC (md5, sha1, sha256, sha384, sha512), HKDF, PBKDF2, AES-GCM/CBC/CTR, X25519, Ed25519
  y XEdDSA (las firmas del protocolo Signal). Es OpenSSL, que solo se enlaza si se importa.

## `estatic:websocket`

```ts
import { connect } from "estatic:websocket";
const r = await connect("wss://example.com/ws", { headers: { Origin: "https://example.com" } });
if (!r.isOk()) print(r.error().message);
const ws = r.value();
await ws.send("hola");                               // sendBytes: mensaje binario
const m = await ws.receive();                        // Result<{ data, binary }, Error>
await ws.close();
```

- Es el cliente; el servidor está en `estatic:http`. Contesta solo a los ping. Al acabar, `receive`
  da un error y `closeCode()` dice por qué. Se puede enviar mientras otra tarea espera en `receive`.

## `estatic:child_process` y `estatic:terminal`

```ts
import child_process, { spawnSync, execSync } from "estatic:child_process";
const r = spawnSync("ls", ["-l"]);               // { status, stdout, stderr, error }
spawnSync("cat", [], { input: "texto" });
const salida = execSync("echo hola | tr a-z A-Z");  // Result<string, Error>
const hijo = child_process.spawn("cat", []);     // async: hijo.stdout.on("data", ...)

import terminal, { color, reset } from "estatic:terminal";
color("green"); terminal.writeLine("ok"); reset();
terminal.columns(); terminal.isTTY(); terminal.moveTo(0, 0); terminal.hideCursor();
```

- `spawnSync`/`execSync` esperan a que termine el proceso (POSIX, en
  `runtime/lib/child_process.hpp`); `status` es el código de salida, 128 + la
  señal si murió por una, o -1 si no arrancó (con `error`). `execSync` usa
  `/bin/sh -c` y devuelve un `Error` si el código no es 0. `spawn` es el
  `ChildProcess` async de siempre (libuv).
- `estatic:terminal` son las operaciones de `console.color`, `console.moveTo`…
  como funciones; sin terminal ANSI no escriben secuencias.

## Webview: librería aparte

La ventana de escritorio con vista web (webview sobre WebKitGTK, solo Linux) ya
no forma parte del runtime: es una librería externa,
[estatic-lib/webview](https://github.com/estatic-lib/webview), que se
instala como cualquier dependencia (ver [Librerías: `etsc install`](#librerías-etsc-install)):

```sh
etsc install webview
```

```ts
import { configure, serveDirectory, runAsync, quit } from "webview/webview";
```

## `estatic:fetch`, `estatic:http` y `estatic:http/drogon`

```ts
import fetch from "estatic:fetch";
const r = await fetch("https://ejemplo.com/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
if (r.isOk()) { const res = r.value(); res.status; res.ok; res.headers.get("content-type"); await res.text(); }

import http, { param } from "estatic:http";          // servidor ligero (cpp-httplib)
// import http, { param } from "estatic:http/drogon"; // mismo código, Drogon (mucho tráfico)
let server: Server = http.createServer();
server.get("/users/:id", (req: Request, res: Response): void => { res.status(200).send("hola " + param(req, "id")); });
server.listen("127.0.0.1", 8080);
```

- `fetch` sin excepciones: un fallo de red es `Result` con el error; un 404 es
  una respuesta con `ok = false`. Cualquier método, cabeceras y cuerpo, con
  libcurl en el pool de bloqueo del bucle de eventos.
- El servidor se elige con el import, sin decorador: `estatic:http`
  (cpp-httplib, una cabecera) o `estatic:http/drogon` (Drogon). La API es la
  misma (`get/post/put/patch/delete`, `listen`, `param`, `query`, `header`) y
  cada programa enlaza solo el servidor que importa. `estatic:http` también
  exporta `fetch`.

## Workers: `estatic:worker_threads`

Hilos con la API de Node: `new Worker("./tarea.ts", { workerData })`, `postMessage`,
`parentPort`… El worker se compila dentro del mismo binario y los tipos de los mensajes se
comprueban al compilar. Ver [`docs/workers.md`](./docs/workers.md).

## Librerías del runtime: `estatic:math`, `estatic:number`, `estatic:date`, `estatic:json` y `estatic:regexp`

`Math` y `Number` de TypeScript son librerías escritas en Estatic
(`runtime/lib/*.ts`), no builtins: se importan.

```ts
import Math, { floor, PI } from "estatic:math";     // las dos formas
Math.floor(2.7); floor(2.7); Math.max(1, 5, 3); Math.hypot(3, 4); Math.PI;

import Number, { parseInt, parseFloat, toFixed, toPrecision, toExponential, toString } from "estatic:number";
Number.isInteger(5); Number.MAX_SAFE_INTEGER; Number.EPSILON;
parseInt("ff", 16); parseFloat("3.14abc");
toFixed(1.005, 2);        // "1.00"   (x.toFixed(2) en TypeScript)
toPrecision(123.456, 4);  // "123.5"
toString(255, 16);        // "ff"
```

- `Math` tiene todas las funciones y constantes de TypeScript, con sus
  resultados (`round(-2.5)` es `-2`, `min(0, -0)` es `-0`, `pow(1, NaN)` es
  `NaN`, `max()` es `-Infinity`).
- Los métodos de `number` (`x.toFixed(2)`, `x.toString(16)`...) son funciones
  que reciben el número: `toFixed(x, 2)`, `toString(x, 16)`. Dan el mismo texto
  que JavaScript, redondeo de empates incluido (comparado con Node en 27.000
  casos).
- Lo que necesita C++ (`<cmath>`, el redondeo decimal exacto) está en
  `runtime/lib/numeric.hpp` y se enlaza con `@cpp_native`.
- El `Math` global sigue existiendo de momento; `import Math from
  "estatic:math"` lo sustituye en el módulo que lo importa.

```ts
import Date, { parse, UTC } from "estatic:date";
const d = new Date(2024, 0, 15, 10, 30);      // hora local
d.getFullYear(); d.getHours(); d.toISOString(); d.setDate(31);
new Date("2024-01-15T10:30:00Z"); new Date(1705314605123); new Date();
Date.now(); Date.UTC(2024, 0, 15); Date.parse("2024-01-15");
```

- `Date` sigue la especificación de ECMAScript: getters y setters locales y UTC,
  `toISOString`, `toUTCString`, `toDateString`, `toString`, `toJSON`, fechas no
  válidas (`NaN`, `"Invalid Date"`, `RangeError` en `toISOString`) y el formato
  ISO de `Date.parse`. Comparado con Node, también con horario de verano.
- La zona local es la del sistema (`TZ`); en `toString` el nombre entre
  paréntesis es la abreviatura del sistema (`CET`), no el nombre largo de Node.
- El calendario está escrito en Estatic; solo el reloj y la zona salen de C++
  (`runtime/lib/date.hpp`).

```ts
import JSON from "estatic:json";
JSON.stringify(usuario);                  // {"nombre":"Ana","edad":30,...}
JSON.stringify(usuario, undefined, 2);    // con sangría
const r = JSON.parse<Usuario>(texto);     // Result<Usuario, Error>
if (r.isOk()) print(r.value().nombre); else print(r.error().message);
const v = JSON.parse(texto);              // Result<JsonValue, Error>
```

- `JSON.parse<T>` rellena la clase o el tipo pedido por estructura: comprueba
  cada campo (`se esperaba string en $.nombre y hay number`), un campo
  `T | undefined` puede faltar o ser `null`, los demás son obligatorios y los
  campos de más se ignoran. Admite números, strings, booleanos, arrays, tuplas,
  clases, `Map<string, T>`, uniones (la primera alternativa que encaja) y
  `JsonValue`. Sin excepciones: el error es un `SyntaxError` dentro del `Result`.
- `JSON.stringify` escribe como JavaScript: los campos `undefined` se omiten,
  `NaN` e `Infinity` son `null`, `Map` y `Set` son `{}` y `space` es un número de
  espacios o un texto. Todavía no admite `replacer` ni llama a `toJSON` (un
  `Date` se escribe con su campo interno; usa `d.toISOString()`).
- Las clases se recorren por los nombres de sus campos, que el generador emite
  en cada struct (`ets_fields`); el resto está en `runtime/lib/json.hpp`.

```ts
const fecha = /(\d{4})-(\d{2})-(\d{2})/;          // o new RegExp("...", "flags")
const m = fecha.exec("hoy es 2024-01-15");         // string[] | null
if (m !== null) print(m[1]);
/^a+b$/i.test("AAAb");
"a1b22".replace(/\d+/g, "#"); "x-y".replace(/(\w)-(\w)/, "$2-$1");
"a, b;c".split(/\s*[,;]\s*/); "a1b22".match(/\d+/g); "k=v".search(/=/);
for (const par of "k1=v1&k2=v2".matchAll(/(\w+)=(\w+)/g)) print(par[1]);
```

- El motor está escrito 100 % en Estatic (sin `std::regex` ni excepciones C++):
  prefiltro literal/máscara de primer byte, **PikeVM** (NFA lineal $O(n \cdot m)$, inmune a ReDoS)
  y VM de backtracking iterativa para *lookahead* (`(?=…)`, `(?!…)`), *lookbehind* (`(?<=…)`, `(?<!…)`),
  grupos con nombre (`(?<x>…)`) y *backreferences* (`\1`, `\k<x>`). Soporta los flags `d`, `g`, `i`,
  `m`, `s`, `u` e `y`, con `lastIndex` en `exec`/`test`.
- `exec` devuelve los grupos, o `null` si no hay match (un grupo que no participa es `""`);
  el índice está en `re.lastMatchIndex`, los grupos con nombre en `re.group("x")` y los pares de
  índices en `re.lastIndices()`. `match` devuelve lo mismo y `matchAll` un array de matches. Los
  índices cuentan bytes, como el resto de strings.
- `replace` admite un texto (`$1`, `$&`, `$<nombre>`, `` $` ``, `$'`, `$$`) o una función:
  `(todo, grupo1, …, posición) => string`.
- Compilación en compilación y metaprogramación: `compileRegex(patrón, flags)` (`@comptime`) +
  `staticRegex(comp)` precompilan el bytecode como constante; `defineRegex("Nombre", patrón, flags)`
  (`@etsgen`) valida el patrón al compilar, genera código AOT especializado y publica `<Nombre>Match`
  (con campos tipados por cada grupo `(?<x>…)`), `test<Nombre>`, `exec<Nombre>`, `matchAll<Nombre>`
  y `replace<Nombre>`.
- El literal `/patrón/flags` es `new RegExp("patrón", "flags")`. No hace falta el
  import: sin él, `estatic:regexp` se carga solo en los ficheros que usan `RegExp` o un
  literal. Con el import y sin `null` en el programa, un match vacío es `undefined`.
- Con un texto constante, `JSON.parse` trabaja en compilación (#273):
  - sin tipo, `JSON.parse('{"a":1,"b":["x"]}')` deduce el tipo del texto (un
    tipo objeto con nombre por forma, `{ a: number; b: string[] }`), así que
    `r.value().b.length` se comprueba en compilación;
  - con tipo, `JSON.parse<Usuario>('{...}')` comprueba el texto al compilar: si
    no encaja es un error (`E3010: ... se esperaba number en $.edad y hay
    string`), y un JSON mal formado también;
  - el resultado sigue siendo `Result<T, Error>`, con la misma firma que con un
    texto que solo se conoce al ejecutar. El valor se construye en compilación
    (`Ok(valor)`, sin parsear al ejecutar) cuando T se compone de `number`,
    `string`, `boolean`, opcionales, arrays e interfaces/clases; con
    `JsonValue`, uniones, `Map` o escapes `\uXXXX` se parsea al ejecutar (ya
    comprobado).

### `estatic:async`: plazos y reintentos

```ts
import { timeout, retry } from "estatic:async";
const texto = await timeout(descargar(), 2000, "");   // "" si no acaba en 2 s
const n = await retry(intentar, 3, 100, -1);          // hasta 3 intentos, 100 ms entre ellos
```

El fallo se expresa con un valor (el último argumento), sin excepciones.

## Errores: `Error` sin excepciones

`Error`, `TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`, `EvalError` y
`URIError` existen como en TypeScript. Por defecto no hay `throw`/`try`/`catch`: se
devuelven dentro de `Result<T, Error>`. Para lanzarlos, mira la sección siguiente.

```ts
function dividir(a: number, b: number): Result<number, Error> {
  if (b == 0) return resultErr<number, Error>(new RangeError("división por cero"));
  return resultOk<number, Error>(a / b);
}
const r = dividir(1, 0);
if (!r.isOk()) print(r.error().toString());     // RangeError: división por cero
const e = new TypeError("tipo malo", { cause: new Error("origen") });
```

`Error` es una **interfaz** (`name`, `message`, `cause: Error | undefined`,
`toString()`): una clase tuya con esos miembros es un `Error`. Con `extends Error` no
hace falta escribirlos:

```typescript
class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); this.name = "HttpError"; }
}
const http = new HttpError(404, "no está");
print(http.toString() + " " + http.status);    // HttpError: no está 404
```

`super(message, { cause })` va antes de usar `this`. Solo se puede extender `Error`, no
`TypeError`; para extender otra clase tuya está [`--inheritance`](#herencia-entre-clases---inheritance). `new Error(…)` construye la implementación base. Están
escritas en ETS en `runtime/prelude/error.ts`.

## Código de Node: `--node`

`etsc run app.ts --node` compila TypeScript escrito para Node sin cambiarlo. Activa `--exceptions`,
`--ref-objects`, `--infer-returns`, `--node-imports`, `--inheritance`, `--any` y `--unknown`; en `estatic.config.json` es
`"compiler": { "node": true }`, y `etsc init --node` crea el proyecto así. Qué compila y qué no, en
[`docs/node.md`](./docs/node.md).

## Excepciones: `--exceptions`

Con `etsc build --exceptions`, o en `estatic.config.json`:

```json
"compiler": { "exceptions": true }
```

se admiten `throw`, `try`, `catch` y `finally`, también con `async` y `await`:

```ts
async function leer(id: number): Promise<string> {
  if (id < 0) throw new RangeError("id negativo");
  await sleep(10);
  return "dato " + id;
}
try { print(await leer(-1)); }
catch (e) { if (e instanceof RangeError) print(e.message); else throw e; }
finally { print("fin"); }
```

- `e` es siempre `Error`; `catch (e: unknown)` y `catch { }` también valen. Para llegar a los
  campos de una clase de error tuya, `if (e instanceof MiError)`.
- Al lanzar se libera todo lo que quedó a medias, igual que con `return`.
- Lo que nadie captura escribe `Uncaught TypeError: …` por stderr y sale con 1. Lo mismo pasa
  con una promesa que falla sin que nadie la espere.
- `Promise.all` y `Promise.race` relanzan el primer error; `Promise.allSettled` da un
  `Result<T, Error>` por tarea.
- Sin la opción, `throw` y `try` no compilan, y el programa se compila como siempre
  (`-fno-exceptions`).

Cada librería conserva el modo de su propio `estatic.config.json`. Si un proyecto sin
excepciones llama a una función que puede lanzar, recibe un `Result<T, Error>`
(`Promise<Result<T, Error>>` si es `async`, y `Result<boolean, Error>` si no devuelve nada):

```ts
import { parse } from "libreria";          // la librería usa throw
const r = parse("");                       // Result<number, Error>
if (!r.isOk()) print(r.error().message);
```

Si lo que se pasa es la función como valor (`xs.map(parse)`), no se convierte: su error pasa
de largo y, si nadie lo captura, termina el programa.

## Promesas encadenadas, asignación si falta e iteradores

```ts
leer("a.txt").then((t) => t.length).then((n) => { console.log(n); }).finally(() => { console.log("fin"); });
opciones.puerto ??= 3000;                     // también ||= y &&=
const primera = lineas?.[0];                  // string | undefined
const m = new Map([["a", 1], ["b", 2]]); const vieja = m.keys().next().value;
switch (valor) { case null: return "nada"; case undefined: return "falta"; default: return valor.trim(); }
console.log({ id: 1, tags: ["x"] }, new Punto());   // { id: 1, tags: [ 'x' ] } Punto { x: 0, y: 0 }
```

`.catch` necesita [`--exceptions`](#excepciones---exceptions). En una función `async`, `return promesa` la espera.
`parseInt`, `parseFloat`, `isNaN`, `isFinite`, `n.toFixed(2)` y `n.toString(16)` no necesitan import. En
`{ ...a, ...b }`, un campo opcional que falta en `b` deja el de `a`. Las diferencias con Node están en
[`LIMITATIONS.md`](./LIMITATIONS.md).

## Imports de Node: `--node-imports`

Con `etsc build --node-imports --exceptions` (o `"compiler": { "nodeImports": true, "exceptions": true }`)
se compila código de Node sin cambiar sus imports: `node:fs`, `path`, `process`, `child_process`, `os`,
`http`… Lo que en Node lanza, lanza, con su `code`:

```ts
import { readFileSync } from "node:fs";
try { console.log(readFileSync("datos.txt", "utf8")); }
catch (e) { console.error((e as NodeJS.ErrnoException).code); }
```

Sin `--exceptions`, las funciones que fallan devuelven `Result<T, Error>`. Qué hay de cada módulo y las
diferencias con Node, en [`docs/node-imports.md`](./docs/node-imports.md).

## Tipos de retorno deducidos: `--infer-returns`

Una función que devuelve un valor lleva su tipo escrito (`E1002`). Con
`etsc build --infer-returns`, o en `estatic.config.json`:

```json
"compiler": { "inferReturns": true }
```

se puede omitir en funciones y métodos, también `async`, generadores y exportados, y sale de
sus `return`, como en TypeScript:

```ts
function crear(id: number, title: string) { return { id, title, done: false }; }
function buscar(xs: number[], n: number) { for (const x of xs) if (x == n) return x; }  // number | undefined
function* cuenta(n: number) { for (let i = 0; i < n; i++) yield i; }                    // Generator<number>
```

- Varios `return` dan la unión de sus tipos, y `return 1` es `number`. Si algún camino no
  devuelve nada, se añade `undefined`.
- En una función recursiva manda el `return` que no depende de la recursión. Si no lo hay, o si
  solo hay `return []`, es `E3013` y se escribe el tipo.
- Las firmas sin cuerpo (interfaces, sobrecargas, `@cpp_native`) lo llevan siempre.

Cada librería conserva el modo de su propio `estatic.config.json`.

Para dejar los tipos escritos en el código en vez de deducirlos cada vez, `etsc migrate
entrada.ts [-o salida.ts]` los añade, y cambia los imports de Node (`"node:fs"`) por los de
`estatic:`. Lo que no puede convertir lo lista en stderr y sale con 1. (Antes se llamaba
`etsc convert`, que sigue funcionando.)

## Objetos por referencia: `--ref-objects`

Con `etsc build --ref-objects`, o `"compiler": { "refObjects": true }`, los objetos, arrays, `Map`
y `Set` se comparten al asignarlos, pasarlos, guardarlos y capturarlos, como en TypeScript, sin
escribir `rc<T>`:

```ts
class Tree {
  parent: Tree | undefined = undefined; children: Tree[] = [];
  constructor(public name: string) { }
  add(child: Tree): this { child.parent = this; this.children.push(child); return this; }
}
const root = new Tree("raíz").add(new Tree("a"));
const first = root.children[0]; first.name = "b";
console.log(root.children[0].name, first.parent === root);   // b true
```

Cada librería conserva su propio modo. Detalles, diferencias y coste en
[`docs/ref-objects.md`](./docs/ref-objects.md).

## Herencia entre clases: `--inheritance`

Con `etsc build --inheritance --ref-objects`, o `"compiler": { "inheritance": true, "refObjects": true }`,
una clase puede extender a otra: `super`, `abstract`, `override`, `protected`, métodos redefinidos
que se buscan por la clase del objeto, e `instanceof` con toda la cadena.

```typescript
class Animal { constructor(public name: string) {} sound(): string { return "..."; } speak(): string { return this.name + ": " + this.sound(); } }
class Dog extends Animal { override sound(): string { return "guau"; } }
const animals: Animal[] = [new Dog("Toby"), new Animal("Pez")];
for (const a of animals) console.log(a.speak());    // Toby: guau · Pez: ...
```

Las interfaces siguen siendo estructurales: `implements` es opcional. Detalles y diferencias con
TypeScript: [`docs/inheritance.md`](./docs/inheritance.md).

## Valores sin tipo conocido: `--any` y `--unknown`

`--any` permite usar un valor sin saber su tipo: se comprueba al ejecutar, y al pasarlo a un tipo. `--unknown` permite
guardarlo, y obliga a comprobar qué es antes de usarlo.

```typescript
const cfg = JSON.parse(text);              // any, con --node
const port: number = cfg.server.port;      // TypeError si no es un number
function size(v: unknown): number { return typeof v === "string" ? v.length : 0; }
```

También con `"compiler": { "any": true, "unknown": true }`. Qué hace cada una y su coste: [`docs/any.md`](./docs/any.md).

## Prelude: código disponible sin import

Los módulos del prelude se ven en todos los demás sin `import`, como los
builtins: el del runtime (`runtime/prelude/*.ts`, por ejemplo `Error`) y el del
proyecto:

```json
// estatic.config.json
"prelude": ["src/std/fetch.ts"]
```

Una declaración local o un import explícito tapan al prelude; si dos módulos del
prelude exportan el mismo nombre es un error. Entre ellos, los módulos del
prelude se importan a mano.

## Clases e interfaces

Las clases son tipos concretos por valor. Una clase cumple una interfaz si tiene
lo que la interfaz pide, como en Go: no hace falta escribir nada en la clase. Un
miembro opcional de la interfaz puede faltar.

```typescript
interface Named { name: string; }
interface Animal extends Named { sound(): string; legs?: number; }
class Dog { name: string = "Toby"; sound(): string { return "guau"; } }
function greet(a: Animal): string { return a.name + ": " + a.sound() + " " + (a.legs ?? 4); }
print(greet(new Dog()));
```

- `interface A extends B, C` copia los miembros de `B` y `C`; también valen
  `Omit<B, "x">` y las interfaces genéricas. Si `A` cambia el tipo de un miembro por
  otro que no encaja, es un error (`E3011`).
- `class Dog implements Animal` es opcional. Solo cambia dónde sale el error si falta
  algo: en la clase (`E3011`) en vez de donde se usa.
- A través de la interfaz, un miembro que alguna clase no tiene (o declara sin el `?`)
  se puede leer. Asignarlo termina el programa si la clase del objeto no lo declara así, y es
  un error al compilar si no lo hace ninguna.
- `rc<Animal>` comparte el objeto en vez de copiarlo
  ([modelo de memoria](./docs/memory-model.md#objetos-compartidos-rct)).

Una clase no puede extender otra clase (`E4504`), salvo `Error` (ver
[Errores](#errores-y-entradasalida)): se compone.

```typescript
class Motor { constructor(public power: number) {} }
class Car {
  constructor(public motor: Motor, public name: string) {}
  power(): number { return this.motor.power; }
}
const car: Car = new Car(new Motor(120), "Coupe");
print(car.power());
```

`get` y `set` funcionan como en TypeScript: `c.valor` llama a `get valor()` y `c.valor = v` a `set valor(v)`.
`c.valor += 1` se escribe entero, `c.valor = c.valor + 1`; una interfaz con el campo `valor` no la cumple un `get`.

### Privados con `#`, claves calculadas e iteradores

```ts
class Pila<T> {
  #items: T[] = [];                                  // no se ve fuera, ni en console.log ni en JSON
  push(x: T): void { this.#items.push(x); }
  *[Symbol.iterator](): IterableIterator<T> { yield* this.#items; }
}
const pila = new Pila<number>(); pila.push(1); pila.push(2);
for (const x of pila) print(x);                      // y [...pila], new Set(pila), Array.from(pila)

enum Estado { Listo = "listo", Hecho = "hecho" }
const cuenta = { [Estado.Listo]: 0, [Estado.Hecho]: 0 };
cuenta[Estado.Listo]++;                              // la clave puede ser una variable de tipo Estado
```

## Operadores en clases

Un operador es un método con el nombre entre comillas: `"+"`, `"-"`, `"*"`,
`"=="`, `"!="`, `"<"`, `"[]"`, `"[]="`, y los unarios `"-"()` y `"!"()`.

```typescript
class V {
  constructor(public x: number) {}
  "+"(o: constRef<V>): V { return new V(this.x + o.x); }
}
const c: V = new V(1) + new V(2);
print(c.x);
```

## Errores y entrada/salida

Por defecto no hay excepciones: las operaciones que pueden fallar devuelven `Result<T, E>`
(`ok`, `err`, `isOk()`, `value()`, `error()`).

```typescript
import fs from "estatic:fs";
const written = fs.writeFileSync("/tmp/a.txt", "hola");
const contents = await fs.readFile("/tmp/a.txt");
if (contents.isOk()) print(contents.value());
else printError(contents.error().message);
```

`print` y `printError` escriben una línea en stdout y stderr; `write` y
`writeError`, sin salto. `console.log/info/debug/trace/warn/error` equivalen a
los anteriores; el resto de `console` está en
[`docs/terminal.md`](./docs/terminal.md).

## Paso de parámetros

**V22 — `T` significa copia**. El dialecto ya no convierte automáticamente
un parámetro `T` a `const T&` para "optimizar" el ABI. Si quieres evitar
la copia, declara el parámetro con `ref<T>` o `constRef<T>`.

```typescript
class Counter { value: number; constructor(v: number) { this.value = v; } }

function inspect(c: constRef<Counter>): number {
  return c.value;  // lectura, no copia
}

function increment(c: ref<Counter>): void {
  c.value = c.value + 1;  // muta el valor del caller
}
```

```cpp
double inspect(const Counter& c);
void increment(Counter& c);
```

| Parámetro fuente | C++ generado |
| --- | --- |
| `T` (sin modifier) | Por valor (copia) |
| `number`, `boolean` (primitivos) | Por valor |
| `ref<T>` | `T&` con lectura y escritura |
| `constRef<T>` | `const T&` (solo lectura) |
| `ptr<T>` | `std::unique_ptr<T>` (ownership exclusivo) |
| `constPtr<T>` | `std::unique_ptr<const T>` (ownership readonly) |

> **Importante**: Estatic **nunca** cambia implícitamente un parámetro `T`
> por una referencia para optimizar el ABI. Si se quiere evitar una copia,
> debe expresarse mediante `ref<T>` o `constRef<T>`.

Las funciones `async` rechazan parámetros `ref<T>` y `constRef<T>`: la
corutina puede seguir viva después de la llamada y el dialecto no modela
lifetimes (rechazado por diseño). Si la corutina necesita el objeto, debe
recibirlo por valor o tomar ownership con `ptr<T>`.

## Arrays y tuplas

```typescript
let values: number[] = [10, 20, 30];
values[1] = 25;

const metadata: [string, boolean] = ["active", true];

print(values.length);
print(values[1]);
print(metadata[0]);
```

Los arrays requieren un único tipo de elemento y admiten índices numéricos. Las tuplas conservan el tipo de cada posición; por eso su índice debe ser un literal entero conocido durante la compilación. Los arrays vacíos necesitan anotación, por ejemplo `let values: number[] = [];`.

## Funciones flecha y closures

Los tipos de función se escriben `(a: T) => R`. Ver
[`docs/closures.md`](./docs/closures.md).

```typescript
function makeAdder(amount: number): (value: number) => number {
  return (value: number): number => value + amount;
}
print(makeAdder(10)(5));
```

## Genéricos

```typescript
function identity<T>(value: T): T {
  return value;
}

function first<T>(values: T[]): T {
  return values[0];
}

class Box<T> {
  value: T;

  get(): T {
    return this.value;
  }
}

const inferred = identity("hello");
const explicit = identity<number>(7);
const box: Box<number> = new Box<number>(42);
```

Los argumentos de tipo de funciones se infieren recorriendo arrays, tuplas, firmas de función y clases genéricas anidadas. También pueden indicarse explícitamente. El analizador detecta conflictos de inferencia y aridad incorrecta. El backend genera `template <typename T>` y deja que C++ realice la instanciación.

Admiten restricciones (`T extends Interface`).

## Sobrecargas y genéricos variádicos

```typescript
function describe(value: number): string {
  return "number=" + numberToString(value);
}

function describe(value: string): string {
  return "string=" + value;
}

function describe<T>(value: T): string {
  return "generic";
}

function logAll<...T>(...values: T): void {
  print(values);
}

print(describe(42.0));       // elige number
print(describe("hello"));    // elige string
print(describe(true));       // elige T
logAll("mixed: ", 10, true);
logAll<number, string>(7, " explicit");
```

Una función puede tener varias declaraciones con el mismo nombre si sus parámetros forman firmas distintas; el tipo de retorno no basta para sobrecargar. Las firmas concretas tienen prioridad sobre las genéricas y el compilador informa cuando dos declaraciones tienen los mismos parámetros, cuando no hay coincidencia o cuando la llamada es ambigua. La sintaxis `<...T>` declara un pack de tipos y `...values: T` su parámetro rest, que debe ser el último. En C++ se generan `template <typename... T>` y `T... values`; al usar el pack como argumento se emite `values...`.

Los métodos también se pueden sobrecargar.

## Async/await con corutinas C++20

```typescript
async function loadValue(): Promise<number> {
  return 21;
}

async function calculate(): Promise<number> {
  const value: number = await loadValue();
  return value * 2;
}

async function notify(message: string): Promise<void> {
  print(message);
  return;
}

const pending: Promise<number> = calculate();
const result: number = await pending;
await notify("async complete");
print(result);
```

`Promise<T>` se emite como el tipo move-only `ets::Task<T>` del runtime. Una función `async` genera una corutina con `co_return`; dentro de ella, `await` genera `co_await`. El retorno puede ser un valor `T` o directamente otro `Promise<T>`, que se aplana mediante `co_await`. En el nivel superior, `await` utiliza `ets::syncWait` porque la función `main` de C++ no puede ser una corutina.

`await` no se admite en funciones síncronas. Hay `Promise.all`, `race`, `any`,
`allSettled` y `resolve`; sin [`--exceptions`](#excepciones---exceptions), una promesa no se rechaza.

`new Promise` convierte en promesa lo que avisa con un callback:

```ts
function esperar(ms: number): Promise<string> {
  return new Promise((resolve) => { setTimeout(() => resolve("listo"), ms); });
}
print(await esperar(10));
```

- El tipo sale de `new Promise<T>` o del contexto; sin ninguno de los dos es `Promise<void>`.
- El segundo parámetro, `reject(error)`, necesita [`--exceptions`](#excepciones---exceptions).
- Si ya nadie puede llamar a `resolve`, el programa termina igual, como en Node. Si la
  espera un `await` del nivel superior, avisa y sale con 13.

## Backend WebAssembly (`--target wasm`)

`etsc` incluye un backend nativo **WebAssembly 1.0** sin herramientas ni dependencias
externas (`emscripten`, `binaryen` o LLVM no hacen falta): emite directamente el
módulo binario `.wasm` y su cargador JavaScript `.mjs` (`loadWasm`), con soporte para
Node y navegador.

```bash
etsc build app.ts --target wasm -o app.wasm   # genera app.wasm + app.mjs
etsc run app.ts --target wasm                 # compila y ejecuta en Node
```

También se puede fijar en `estatic.config.json` con `"target": "wasm"`.

Soporta aritmética/bitwise, strings UTF-8, clases y herencia (`--inheritance --ref-objects`),
interfaces con despacho dinámico, arrays y métodos de orden superior, `Map`/`Set`,
`Optional`/`Result`, closures, excepciones (`--exceptions`), `estatic:json`,
`estatic:regexp`, generadores (`function*`), `async`/`await`, `Promise` e
interoperabilidad JS async desde el `.mjs` generado. Límites propios de WASM en
[`LIMITATIONS.md`](./LIMITATIONS.md#webassembly---target-wasm).

## Editor

`editors/neovim`, `editors/vscode` y `editors/tree-sitter-estatic`; cada una con
su README. El proxy LSP vive en
[estatic-lsp-proxy](https://github.com/realprosl/estatic-lsp-proxy).

## Desarrollo

Arquitectura y pruebas en [`PROJECT.md`](./PROJECT.md) y
[`compiler/README.md`](./compiler/README.md).

```bash
npm test
npm run test:fast
npm run test:wasm
npm run test:e2e
```

## Licencia

MIT — ver [`LICENSE`](LICENSE).
