# Instalación y trabajo con etsc

Sin clonar el repositorio:

```sh
curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | sudo bash
# o, en tu usuario:
curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | bash -s -- --prefix "$HOME/.local"
```

El script clona lo mínimo (`git clone --depth 1`) en una carpeta temporal,
ejecuta desde ahí el `install.sh` normal con las opciones que le pases y la
borra al acabar. `ESTC_REF=<rama o etiqueta>` instala otra rama o una versión
concreta (cada fusión en `main` publica una etiqueta `vX.Y.Z`) y
`ESTC_REPO=<url>`, otro repositorio:

```sh
curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/v1.77.0/install.sh | ESTC_REF=v1.77.0 bash
```

## Actualizar

Con `etsc` ya instalado:

```sh
etsc update            # a la última versión publicada
etsc update 1.77.0     # a una versión concreta (también v1.77.0; sirve para volver atrás)
etsc update --list     # versiones disponibles, marcando la instalada
etsc update --dry-run  # dice si hay una versión nueva, sin instalar (sale con 1 si la hay)
etsc update -- --force # lo que vaya tras `--` se pasa a install.sh
```

Consulta las etiquetas `vX.Y.Z` con `git ls-remote`, descarga la elegida
(`git clone --depth 1`) y ejecuta su `install.sh` con el mismo prefijo que la
instalación actual. Si la instalación está en `/usr/local`, hace falta
`sudo etsc update`. La versión nueva se publica de golpe al final: si algo
falla, la anterior sigue funcionando. `ESTC_REPO` cambia el repositorio.
Después conviene ejecutar `etsc update-types` en cada proyecto.

Desde un clon:

```sh
git clone --recurse-submodules https://github.com/realprosl/estatic_ts.git
cd estatic_ts
./install.sh
etsc init mi-proyecto
cd mi-proyecto
etsc build
etsc run
```

`install.sh` instala `/usr/local/bin/etsc` y sus archivos privados bajo
`/usr/local/lib/estc/`. Se necesitan permisos sobre ese prefijo. Para una
instalación personal:

```sh
./install.sh --prefix "$HOME/.local"
export PATH="$HOME/.local/bin:$PATH"
```

## Bootstrap y ejecución nativa

La instalación **no usa Node.js**. La semilla (`native-cpp/compiler/unity.cpp`)
es el C++ que el compilador de `compiler/` genera de sí mismo; compilada con el
compilador C++20 del sistema es un `etsc` completo, que compila `compiler/`
(generación 2). Ese segundo `etsc` es el que se instala. Todo el compilador
—análisis, lowering, backend y coordinador— está escrito en ETS y es
autoalojado.

### Una sola copia de cada pieza C++

`native-cpp/` contiene la semilla generada (`compiler/unity.cpp`), las
plantillas y sus scripts. El C++ escrito a mano tiene una única ubicación y lo
comparten la semilla, el compilador de `compiler/`, `install.sh`, el CI y los
programas generados:

- `runtime/`: el runtime C++ (el que se publica en la instalación).
- `compiler/modules/*.hpp`: cabeceras de frontera nativa.
- `types/`: las declaraciones canónicas.

`native-cpp/build-all.sh` e `install.sh` compilan con `-I<repo>`, así que no
hay copias que puedan desincronizarse. Un cambio en el runtime no requiere
regenerar la semilla, salvo que rompa la API que usa el compilador generado. Para usar la semilla sin instalar, `ESTC_ROOT` apunta a la
raíz del repositorio.

La distribución incluye `compiler/modules/platform.hpp`, necesaria para
compilar los fuentes de bootstrap con el compilador instalado. La cabecera
mantiene su ruta de inclusión también al mover la instalación.

### Precompilados por defecto

`install.sh` construye dos piezas y, **por defecto, usa la versión precompilada
de cada una** (Linux x86_64 o macOS arm64). Los precompilados no están en
`main`: viven en la rama `prebuilt`, que el CI sobrescribe con un único commit
para no acumular binarios en el historial, e `install.sh` la descarga
(`git clone --depth 1`) en `native-cpp/prebuilt/` (ignorado por git):

| Pieza | Precompilado | Para recompilarla |
|---|---|---|
| Semilla (`frontend` + `etsc` de `native-cpp/`) | `prebuilt/<plataforma>/` | `--force-seed` |
| Compilador de `compiler/` (generación 2, el `etsc` que se instala) | `prebuilt/<plataforma>/compiler/` | `--force-compiler` |

`--force` fuerza las dos. Cada precompilado solo se usa si su huella (sha256 de
sus fuentes) coincide con el checkout; si no hay para la plataforma o está
desfasado, se compila automáticamente.

La rama guarda, además del último `main`, las **12 últimas compilaciones por
huella de fuentes** (`by-inputs/<plataforma>/<huella>/`), y el CI las publica ya
desde cada PR. `fetch-prebuilt.sh` calcula la huella del checkout
(`native-cpp/prebuilt-inputs.sh`) y baja justo esa: instalar o hacer
`etsc update` a una versión recién fusionada, o a una de las anteriores, usa su
binario sin compilar. Son binarios autocontenidos: estáticos
en Linux y, en macOS, sin más dependencias que las del sistema.

En el caso normal no hace falta la semilla: `install.sh` descarga primero
**solo el compilador de tu plataforma** (`prebuilt/<plataforma>/compiler/`, con
un clon parcial) y, si su huella coincide con las fuentes, lo instala
directamente, sin descargar ni preparar la semilla. Solo si no coincide (por
ejemplo, en una rama con cambios en `compiler/` o en el runtime), o con
`--force-compiler`, `--seed-only` o `--seed`, se descarga la semilla de tu
plataforma y se sigue el camino completo.

```sh
./install.sh                    # usa los precompilados
./install.sh --force-seed       # recompila solo la semilla
./install.sh --force-compiler   # recompila solo el compilador de compiler/
./install.sh --help             # todas las opciones
```

Detalles en [`native-cpp/README.md`](native-cpp/README.md).

Para **regenerar la semilla** (cuando cambia el lowering o el backend de
`compiler/`) basta el propio compilador, sin Node:

```sh
bash native-cpp/regenerate.sh
```

Solo se publica cuando dos rondas seguidas emiten el mismo IR y el mismo C++
(punto fijo). Es un paso de desarrollo: `install.sh` nunca lo invoca.

El ejecutable instalado es `etsc`. La distribución contiene el adaptador
`native/frontend` (protocolo fuente→IR de las herramientas de desarrollo),
plantillas, tipos del editor, cabeceras y runtime precompilado; no instala el
antiguo launcher que ejecutaba Node. Al actualizar una instalación anterior,
se retiran `estc` y `nativo` sólo si sus hashes prueban que pertenecen a esa
instalación. Un enlace npm de `etsc` al CLI de este mismo clon se sustituye
por el binario nativo. Un comando
ajeno no se sobrescribe. El prefijo completo puede trasladarse.

Requisitos de construcción: C++20 (GCC/Clang), `ar`, `git`, `cmake`, `make` y
`perl`. Nada más: el usuario no instala libuv, libcurl, OpenSSL, zlib, libuuid ni
Drogon (ni sus paquetes `-dev`).

Las dependencias nativas del runtime (zlib, libuuid, OpenSSL, libuv, libcurl y
Drogon con jsoncpp y trantor) las descarga y compila `install.sh` (paso «Dependencias del
runtime») en las versiones fijadas en `scripts/runtime-deps.versions`, como
bibliotecas estáticas dentro de la carpeta de esa versión
(`<prefijo>/lib/estc/releases/<versión>/build/libs/<nombre>`). El driver las
enlaza desde ahí, así que compilar un programa pequeño que use Drogon no
compila Drogon, y cada versión de `etsc` lleva las suyas sin pisar a otras. Las
fuentes y lo compilado se reutilizan en `~/.cache/estc/deps` (`ESTC_DEPS_CACHE`),
por lo que `etsc update` solo recompila lo que cambia de versión. La primera
instalación tarda (varios minutos); si una dependencia no se descarga o no
compila, la instalación falla y no publica nada. No se modifican paquetes del
sistema. libuuid es una implementación mínima propia (`scripts/deps/uuid`, solo
UUID v4 aleatorios, lo único que usa Drogon) porque la de util-linux exige
autotools; en macOS se usa la del sistema. `--system-deps` (o `ESTC_SYSTEM_DEPS=1`) las omite y usa las del
sistema, para empaquetadores de distribuciones. En un clon de desarrollo,
`scripts/build-runtime-deps.sh --out build/libs` las deja en `build/libs/`.
Node sólo hace falta para regenerar la semilla y para las herramientas de
desarrollo.

`--cxx clang++`, `CXX` y `AR` seleccionan herramientas. `--seed BIN` reutiliza
una semilla (`etsc`) ya construida en vez de construirla.
Una actualización prepara una distribución nueva antes de publicar el comando.

## Proyectos y configuración

`etsc init` genera `src/main.ts`, los tipos del editor y `estatic.config.json`.
`build` usa esa configuración; `run` construye y ejecuta, pasando los argumentos
y conservando el código de salida:

```sh
etsc run -- argumento1 argumento2
etsc build src/main.ts -o build/main.cpp --binary build/main
etsc run src/main.ts -- argumento1
etsc update-types .
etsc run --verbose  # fases, comandos, cachés y tiempos
etsc build --verbose --no-progress  # progreso sin animaciones
etsc --help  # también -h y -H
etsc --version  # también -version, -v, -V y /V
```

El driver admite también `estatic.config.ts` cuando contiene un objeto
`export default` declarativo (claves, arrays, strings y valores JSON).
**No ejecuta configuraciones JavaScript dinámicas.** Éstas se rechazan con un
diagnóstico; deben expresarse mediante JSON u opciones del comando. También
se admiten `--config`, `--check`, `--emit-ir`, `--from-ir`, aliases, raíces de
módulos, flags del compilador/enlazador y un frontend alternativo. El IR JSON
presupone un productor de confianza que lo haya verificado.

## Tipos y caché del proyecto

`etsc init` admite un directorio existente y conserva sus archivos: si alguno
colisiona con una plantilla, aborta antes de escribir. Copia las declaraciones
canónicas a `types/estatic.d.ts` y genera un `tsconfig.json` que las carga para
que el editor conozca los globales del dialecto sin imports. `etsc update-types`
permite refrescarlas conservando un respaldo de las anteriores.

Los proyectos nativos nuevos crean `.build/` (ignorado por Git):

- `.build/cache/syntax`: caché del frontend nativo.
- `.build/cache/objects`: objetos C++ de compilaciones anteriores, con hashes de
  contenido, compilador, flags, entorno de includes y dependencias de cabeceras.
- `.build/generated`: versiones del C++ generado identificadas por contenido.
- `.build/runtime`: archivos estáticos del runtime, reutilizados desde la
  distribución instalada cuando son compatibles.

Los resultados finales siguen en `build/app.cpp` y `build/app`. Los proyectos
existentes conservan sus rutas `incremental.cacheDirectory` y
`incremental.generatedDirectory`, relativas al archivo de configuración.
`incremental.enabled: false` desactiva la caché de objetos y fuentes generadas
del proyecto. El runtime mantiene su caché compartida en ese caso. Cada build
vuelve a verificar el programa y enlaza el ejecutable; reutiliza la compilación
a objeto cuando sus entradas siguen siendo válidas. Los archivos corruptos o
las cabeceras modificadas invalidan los objetos correspondientes.

## Runtime preparado

La instalación precompila libuv/red y cpp-httplib con el propio compilador
recién instalado, y deja los archivos estáticos en la distribución para que el
primer build no tenga que compilarlos. Los builds enlazan esos archivos
estáticos, validando compilador, arquitectura, flags de ABI, fuentes,
dependencias e integridad.

Si el entorno no tiene las cabeceras de libuv, el instalador avisa y deja que
el compilador construya el runtime en el primer uso: la instalación nunca
falla por esto. La optimización del runtime es `-O2`; los perfiles
normales reutilizan los mismos archivos aunque el programa use `-O0`.

Los perfiles distintos se construyen bajo `$XDG_CACHE_HOME/estc/runtime` o
`~/.cache/estc/runtime`, sin escribir en el prefijo instalado.
`ESTC_RUNTIME_CACHE` permite seleccionar otra caché (`ESTATIC_RUNTIME_CACHE`
continúa admitido). Cabeceras modificadas o archivos corruptos invalidan la
caché. `npm run bootstrap:runtime` prepara la misma caché en el clon.

## Verificación

`npm run test:bootstrap:ir:cpp` ejecuta la suite del backend con emisión y
build nativos. `npm run test:bootstrap:install` prueba la instalación aislada,
creación de proyecto, async, actualización, traslado del prefijo, argumentos,
códigos de salida y perfiles de runtime. En esa prueba, Node/nodejs/npm se
sustituyen por comandos que fallan: cualquier intento de ejecutarlos se detecta.
También se comprueba que no se instalan `src/` ni el driver TypeScript.

Validación: **75/75** pruebas del backend, **4/4** de instalación/caché y
migración de nombre, **19/19** regresiones de proyectos, versión y documentación.
El audit nativo de esa revisión compiló **126/131 ejemplos válidos**
(los mismos cinco rechazos explícitos de capacidades pendientes), sin ejecutar
servidores ni operaciones de red. No se anuncia un total global nuevo.
