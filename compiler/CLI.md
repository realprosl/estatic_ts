# Driver nativo etsc

[`install.sh`](../INSTALL.md) construye e instala `etsc`. Compila la semilla C++
de `native-cpp/` —el C++ que el compilador genera de sí mismo— y con ella compila
`compiler/`. El recorrido instalado funciona sin Node, y
la semilla se regenera con `native-cpp/regenerate.sh`. Node solo participa en las
herramientas de desarrollo/pruebas.

```sh
etsc init proyecto
cd proyecto
etsc build
etsc run -- argumento1
etsc --check src/main.ts
etsc src/main.ts -o build/main.cpp --emit-ir build/main.ir.json --build
etsc --from-ir build/main.ir.json --run
```

Sin `--release` se compila con `-O0`, y `etsc build` lo avisa por stderr
(`compilando sin optimizar; usa --release`); `--no-progress` calla el aviso (ver
[Rendimiento](../README.md#rendimiento---release-number-e-i64)).

`--tree` quita del binario lo que el programa no usa (una sola unidad, secciones descartadas y sin símbolos). `--explain-perf` comprueba y lista las copias evitables.

`--auto-ref` quita las copias evitables sin tocar el código: un argumento grande que la
función solo lee llega por referencia. El resultado del programa no cambia. La copia se
mantiene si, durante la llamada, algo podría escribir en el original: otro `rc` al mismo
objeto, una variable global, un callback desconocido o un método de interfaz. Tampoco
afecta a funciones `async`, closures, `@dlexport` ni a las del runtime. También se activa
con `"compiler": { "autoRef": true }`, y con `--explain-perf --auto-ref` se listan solo las
copias que quedan: en esas no se ha podido demostrar que la copia sobre, así que revisa
quién más toca el valor antes de declarar `constRef` a mano.

`--ref-objects` comparte los objetos al asignarlos, como TypeScript; también con
`"compiler": { "refObjects": true }` ([`docs/ref-objects.md`](../docs/ref-objects.md)).

`--node` activa a la vez `--exceptions`, `--ref-objects`, `--infer-returns`, `--node-imports`,
`--inheritance`, `--any` y `--unknown`, para compilar código de Node tal cual; también con `"compiler": { "node": true }`, y
`etsc init --node` crea el proyecto así ([`docs/node.md`](../docs/node.md)). Con `"node": true`, un modo
puesto a `false` queda quitado.

`--inheritance` permite `class B extends A`; necesita `--ref-objects`. También con
`"compiler": { "inheritance": true }` ([`docs/inheritance.md`](../docs/inheritance.md)).

`--any` y `--unknown` permiten esos tipos: el primero se comprueba al ejecutar y el segundo, al compilar. También con
`"compiler": { "any": true, "unknown": true }` ([`docs/any.md`](../docs/any.md)).

`--exceptions` admite `throw`, `try`, `catch` y `finally`; también con
`"compiler": { "exceptions": true }` ([Excepciones](../README.md#excepciones---exceptions)).
Cada dependencia conserva el modo de su propio `estatic.config.json`.

`--node-imports` entiende los imports de Node (`node:fs`, `path`…) y sus globales; también con
`"compiler": { "nodeImports": true }` ([`docs/node-imports.md`](../docs/node-imports.md)).

`--infer-returns` deduce el tipo de retorno que falta en funciones y métodos; también con
`"compiler": { "inferReturns": true }` ([Tipos de retorno deducidos](../README.md#tipos-de-retorno-deducidos---infer-returns)).
Cada dependencia conserva el modo de su propio `estatic.config.json`.

`etsc migrate entrada.ts [-o salida.ts]` escribe esos tipos en el código y cambia los imports de
Node por los de `estatic:` (antes, `etsc convert`: sigue funcionando y avisa del cambio de nombre).

`--unchecked` quita la comprobación de rango de `a[i]` (fuera de rango = comportamiento indefinido) y, con `--release`, añade `-O3`.

`--target cpp|wasm` elige el backend: `cpp` (por defecto, C++20 nativo) o `wasm` (WebAssembly 1.0 nativo sin dependencias externas; emite `.wasm` y wrapper `.mjs`, y con `etsc run --target wasm` lo ejecuta directamente; también con `"target": "wasm"` en `estatic.config.json`).

`--fix` aplica los arreglos automáticos seguros sugeridos por el compilador (por ejemplo cambiar `const` por `let`, añadir `async`, o añadir imports faltantes). `--dry-run` muestra los cambios sin modificar ficheros y `--unsafe` aplica también arreglos con riesgo de cambiar el comportamiento. `--max-errors N` limita el número de errores mostrados (`0` = todos; por defecto `15`).

`--dump-etsgen` vuelca el código generado por `@etsgen` y `@derive(...)`. `--format json` (con `--check`) emite diagnósticos en JSON para LSP, `--stdin-file <ruta>` lee el código sin guardar de esa ruta desde stdin y `--emit-interface` imprime la interfaz pública del módulo y su `interfaceHash`.

`--jobs N` controla los procesos de análisis paralelo (`1..32`), `--profile-analysis` muestra tiempos/CPU/RSS por fase, `--unity` compila el programa en una sola unidad `.cpp` y `--shared` genera una librería dinámica (`.so`/`.dylib`) con las funciones `@dlexport`.

`etsc --help` enumera las opciones. El driver reutiliza la configuración de
entry, aliases, raíces, outputs, compilador, flags y bibliotecas. `init` genera
`estatic.config.json` (con `--no-src` no crea `src/`, para una carpeta que ya
tiene su código; nunca sobrescribe archivos existentes); se admiten configuraciones TS de objeto declarativo,
pero no ejecución de configuraciones JavaScript dinámicas. `--root`, `--alias`
y `--cache` llegan al cargador nativo. `--cache` es de sintaxis, no una caché
semántica persistente. El perfil instalado puede ser de sólo lectura.

El enlace reutiliza el runtime preparado y comprueba sus dependencias/ABI.
Los perfiles diferentes usan la caché del usuario. Se respetan los wrappers
HTTP existentes: httplib por defecto y Drogon al importar `estatic:http/drogon`, además del
cliente libcurl. No se descargan dependencias durante los builds.

## Formateador

```sh
etsc fmt src main.ts      # reescribe los .ts y .ets (los directorios, enteros)
etsc fmt --check src      # lista los que cambiarían; sale con 1 si hay alguno
etsc fmt - < main.ts      # de stdin a stdout
```

Solo cambia espacios: sangría de 2, separación entre tokens, líneas en blanco
repetidas y el salto final. No une ni parte líneas. Conserva comentarios, cadenas y
plantillas, y compara los tokens antes de escribir. Un fichero con errores de sintaxis
se deja como está. En los directorios se saltan `node_modules`, `build`, los ocultos
y los `.d.ts`.

## Salida

Códigos de salida: 0 en éxito, 1 en error de compilación y 2 en uso inválido.
`run` propaga el código del programa. La generación fallida no escribe C++ ni
el JSON de `--emit-ir`. La entrada `--from-ir` presupone IR verificado de un
productor de confianza; la frontera del host no sustituye al verificador.

Este recorrido emite una unidad C++ del proyecto y reutiliza su objeto cuando
las entradas y dependencias de la caché siguen siendo válidas.

## Modo watch

```sh
etsc watch                         # reconstruye el proyecto al cambiar una fuente
etsc watch run src/main.ts -- a b  # además lanza el programa, y lo relanza
```

`etsc watch [build|run] [entrada] [opciones de build]` vigila los módulos que usa el
programa y su configuración. Si la construcción falla, espera al siguiente cambio
(también a que se cree un módulo que falta). Con `run`, detiene el programa en marcha
antes de relanzarlo. Se termina con Ctrl+C. No admite `--check` ni `--from-ir`.
