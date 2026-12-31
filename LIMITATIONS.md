# Limitaciones del dialecto Estatic

Comprobado con **etsc 1.297.0** (31 dic 2026). Estatic es un subconjunto estático
de TypeScript que compila a **C++20** y **WebAssembly 1.0** (`--target wasm`); no
pretende aceptar TypeScript arbitrario.

---

## ✅ Implementado

El uso de cada característica está en [`README.md`](./README.md).

- **Tipos**: `number`, `i64` y demás enteros y flotantes con tamaño (`i8`..`i64`,
  `u8`..`u64`, `f32`, `f64`), `bigint`, `string`, `boolean`, `void`, `symbol`,
  literales, uniones, intersecciones, genéricos con restricciones y packs, `keyof`,
  `typeof`, acceso indexado, condicionales, `infer`, mapped, plantillas, tipos de
  utilidad, `satisfies`, `as`.
- **Valores ausentes y vacíos**: `T | undefined` y `T | null` (distinguidos al
  imprimir, en JSON y con `===`), `?.`, `?.[i]`, `?.()`, `??`, `??=`, `||=`,
  `&&=`, `== null`.
- **Clases**: por valor por defecto, genéricas, con `private`/`protected`/`public`,
  `#privados`, `get`/`set`, `readonly`, `static`, operadores como métodos e
  interfaces estructurales; herencia (`extends`, `super`, `abstract`, `override`)
  con [`--inheritance`](./docs/inheritance.md).
- **Funciones**: sobrecargas, parámetros opcionales, rest y con valor por
  defecto, closures, `function*` y métodos `*walk()`, `async`/`await` (también en primer nivel).
- **Control de flujo**: `if`, `if comptime (…)`, `for`, `for…of`, `for…in`,
  `for await`, `while`, `do…while`, `switch` sobre números, strings y enums,
  `match`, ternario, `using` (`Symbol.dispose`).
- **Conversiones**: `Number(x)`, `String(x)`, `Boolean(x)`, también como callback (`xs.map(Number)`).
- **Sintaxis**: `===`, `**`, `>>>`, template literals, spread de objetos y arrays,
  destructuring (incluidos `for…of`/`for…in`/`for await` con o sin `const`/`let`,
  huecos, defaults, resto y patrones anidados), `import` dinámico con ruta literal.
- **Memoria**: `ptr<T>` (`T*`), `constPtr<T>`, `ref<T>` (`T&`), `constRef<T>`,
  `rc<T>` (`T^`), `weak<T>` (`T~`), `move`. Ver
  [`docs/memory-model.md`](./docs/memory-model.md).
- **Compilación y metaprogramación**: `comptime((): T => …)`, `@comptime`,
  `if comptime (…)`, `@etsgen`, `@derive(Debug, Eq, Clone, Json, Hash)`, `@cppgen`,
  [`estatic:meta`](./docs/meta.md) (`fieldsOf`, `methodsOf`, `enumValues`,
  `hasField`, `isSameType`, `staticAssert`, `embedText`, `embedBytes`, `buildEnv`),
  arreglos automáticos con `etsc --fix`.
- **Destinos y runtime**: backend C++20 nativo (por defecto), backend
  **WebAssembly 1.0** (`--target wasm`, sin dependencias externas; emite `.wasm` +
  wrapper `.mjs`) y librerías `estatic:*` (ver README).

---

## `throw`, `try`, `catch` y `finally`: solo con `--exceptions`

Por defecto no hay excepciones y lo que puede fallar devuelve `Result<T, E>`. El modo se
activa con `--exceptions` o `"compiler": { "exceptions": true }`
([README](./README.md#excepciones---exceptions)). Diferencias con TypeScript:

- Solo se lanzan errores: `throw "texto"` no compila. En `catch (e)`, `e` es siempre `Error`.
- Un fallo del propio programa (índice fuera de rango, `value()` de un `Result` con error)
  sigue terminándolo: no se puede capturar.
- Las librerías `estatic:*` siguen devolviendo `Result`; no lanzan. Las que se importan con el nombre de
  Node (`node:fs`), con [`--node-imports`](./docs/node-imports.md), sí.
- No hay etiquetas en `break` y `continue`.
- Si se descarta una tarea que espera un `await`, sus `finally` no se ejecutan.

---

## Tipos de retorno: escritos, o deducidos con `--infer-returns`

Sin la opción, una función que devuelve un valor lleva su tipo ([README](./README.md#tipos-de-retorno-deducidos---infer-returns)). Al deducirlo, a diferencia de TypeScript:

- Una función recursiva que devuelve un objeto sin nombre que la contiene, o cuyos `return`
  dependen todos de ella, es `E3013`: se escribe el tipo.
- `return promesa` en una función `async` la espera, salvo dentro de un `try`, donde sus errores no
  llegarían al `catch`: ahí se escribe `return await promesa`.
- `return this` y devolver un parámetro `ref<T>` dan una copia, igual que con el tipo escrito.

---

## ❌ Rechazado por diseño

Estas features **no se implementarán** — son incompatibles con las garantías
del dialecto (RAII puro, sin vtable implícita por defecto, sin tipado dinámico sin opt-in).

| Feature rechazada | Razón |
|---|---|
| Herencia entre clases sin [`--inheritance`](./docs/inheritance.md) | Necesita objetos compartidos. Sin la opción hay `interface A extends B`, `implements` (opcional) y `class A extends Error` |
| Extender clases de `estatic:*` o `TypeError`, y redefinir métodos con parámetros de tipo propios | También con `--inheritance` |
| `any`, `unknown` y `object` sin [`--any` y `--unknown`](./docs/any.md) | Con ellas sí se admiten (también como parámetros); lo que no está es `eval`, `Proxy`, `Object.defineProperty` y cambiar prototipos |
| `eval` | Seguridad + rendimiento |
| **Lifetimes**: parámetros de lifetime (`<'a>`), análisis de lifetimes entre funciones y préstamos (`ref<T>`/`constRef<T>`) devueltos o guardados en campos | La propiedad se transfiere con `move`: lo que tiene que vivir más que la función que lo creó se devuelve o se mueve a su nuevo dueño (p. ej. el padre), que lo libera por RAII al dejar de existir. Los préstamos nunca se devuelven ni se guardan, así que no pueden sobrevivir al objeto y no hace falta modelar duraciones |
| **Inserción de métodos dinámicos de clase después de la declaración** (añadir métodos a un objeto o a una clase ya declarada desde fuera, estilo *declaration merging* o *prototype augmentation*) | Los tipos del dialecto son nominales y cerrados: un tipo se declara una vez y su forma es fija. Abrirlo rompería el tipado nominal, la unicidad de los ids de símbolo y el aislamiento entre módulos |

Estas seis exclusiones son la **frontera del dialecto** y no carencias de
implementación: se mantienen aunque el resto de TypeScript se incorpore.

---

## 🟡 Pendiente / TS no cubierto

### Sintaxis y tipos

- Etiquetas (`continue outer`); `get` y `set` en un literal de objeto (en una clase y en una interfaz, sí);
  clases como expresión (`static B = class { … }`); métodos genéricos en un literal; `this` en un método de un literal.
- Sobre un tipo genérico: `Partial<T>` y mapped types `{ [K in keyof T]: … }` con `T` un parámetro de una clase o
  función (con un tipo concreto, sí; `keyof T` y `T[K]`, también). Comparar dos `T[keyof T]` con `<`.
- `o[clave]` con una clave `"a" | "b"` o un enum necesita que los campos que puede elegir tengan el mismo tipo.
- Una flecha genérica solo como `const f = <T>(x: T) => …`.
- `p.then(f, g)` con `f` que no sea el `resolve` de un `new Promise`: usa `.catch(g)`. `o.promesa.then(…)` sobre un
  campo que se vuelve a usar (`E4102`): `await o.promesa`. `p.then` sobre un método `async` de un objeto sin
  `--ref-objects` (`o.leer().then(…)`): `E4204`.
- Un resto o un valor por defecto en un parámetro con patrón a la vez: `({ a, ...r }: T = {}) => …`.
- Un `for` que declara varias variables y crea funciones en su cuerpo.
- `RegExp.exec(…).index`, `Object.is`, `Object.isFrozen`, `Object.assign` sobre un objeto que ya existe,
  `Object.values` de un enum numérico, `normalize("NFKC")` / `normalize("NFKD")` (sí `NFC` y `NFD`),
  `(await fetch(…)).json()` y `Headers`.
- Un literal de objeto como valor de una interfaz con métodos (`{ run: (n) => … }`): usa una
  clase, o declara el miembro como función (`run: (n: number) => string`).
- `await` sobre el elemento de un `for…of` sin `--ref-objects` (`for (const t of tareas) await t.run()`): recorre
  con índice o usa `--ref-objects`.
- Pasar una función a un método de interfaz mientras se recorre un array global con `for…of`
  (E4104): recórrelo con índice.
- Asignar a través de una interfaz un campo que ninguna de sus clases declara con ese tipo.
- Usar un `rc<rc<Dog>[]>` como `rc<rc<Animal>[]>` (con
  [`--ref-objects`](./docs/ref-objects.md), un `Dog[]` sí vale como `Animal[]`).
- `const x = null` sin tipo. `x ??= y`, `||=` y `&&=` con una llamada o `++` a la izquierda.
- Guardar o devolver el generador de un método (`const l = [o.walk()]`, `return o.walk()`) y
  modificar su objeto mientras se recorre: se recorre en el momento (`E4204`, `E4207`).
- `new Promise(async (resolve) => …)`, y `resolve(otraPromesa)`: espera antes su valor.
- `import()` solo con la ruta escrita como un texto; el módulo se incluye al
  compilar y el objeto no trae sus clases ni sus funciones genéricas.
- Imports circulares entre módulos, `http.request`, `for…in` e `in` sobre interfaces/clases cerradas
  (sobre `Record<K, V>` / `Map` sí están soportados, y `for…in` sobre arrays), y cumplir
  un campo de interfaz con un `get`.
- `.bind`, `await` de un valor que no es promesa, `const enum`, acceso inverso `E[5]` en enums
  numéricos y el operador coma.
- `Object.groupBy`, `copyWithin`, `Set.union`, el tipo `RegExpExecArray`, `String.raw` en
  plantillas etiquetadas y `toString(16)` de `bigint`.
- Nombres globales `globalThis`, `eval`.

### Comportamiento distinto de TypeScript

- `console.log` de un objeto escribe sus campos en el orden del tipo, no en el que se escribieron. Una
  variable de un tipo interfaz sin métodos solo tiene los campos de la interfaz: es lo que se imprime. Un `Error`
  sale como `[Error: mensaje]`, sin la pila. `console.log("%s", "a")` no formatea especificadores tipo `printf`.
- `{ ...a, ...b }`: un campo opcional de `b` escrito como `undefined` no pisa el de `a` (en Node, sí); no se
  distingue de uno que falta.
- `const it = m.keys()` con `it.next()` recorre las claves que había al pedirlo, no las que cambien después.
- Lo que se modifica con `r["k"]?.push(x)` es una copia: `r["k"]` es un `T | undefined` que se lee del `Map`.
- Si se sale de un `for…of` porque algo lanza, el generador guardado en una variable no se cierra; al
  cerrarlo (`break`, `return`) no se ejecutan sus `finally`.
- `string.length` y los índices cuentan **bytes UTF-8**: `"año".length` es 4. `for…of`, `[...s]` y `split("")` van
  carácter a carácter, y un emoji es uno solo (en Node, `split("")` lo parte en dos). Indexar fuera de rango
  (`"Hello"[7]`) devuelve `""`, `toUpperCase()`/`toLowerCase()` solo transforman ASCII y `localeCompare` ordena por bytes.
- `lista.length = n` solo acorta; alargarla termina el programa con un mensaje. `Object.freeze(x)` devuelve `x` sin congelarlo.
- Los `#privados` no se ven en `console.log`, JSON ni `Object.keys`, como en Node. `toJSON()` de una clase tuya no lo usa
  `JSON.stringify` (el de `Date`, sí). `JSON.parse` sin importar `estatic:json` devuelve `null` ante JSON inválido.
- En enteros de tamaño fijo (`i8`..`i64`, `u8`..`u64`), el desbordamiento aritmético, la división por cero, un desplazamiento
  fuera de rango o convertir `NaN`/infinito/fuera de rango con `as` aborta el programa con un mensaje en `stderr`
  (no envuelve en módulo 2^N).
- Una función `(…) => void | Promise<void>` se trata como `async`: lo que lanza llega a su promesa.
- `RegExp` usa un motor propio escrito 100 % en Estatic (`estatic:regexp`, sin `std::regex` ni
  excepciones C++): PikeVM lineal (inmune a ReDoS) + VM de backtracking iterativa con
  lookahead/lookbehind, backreferences (`\1`, `\k<nombre>`), grupos con nombre (`(?<x>…)`),
  flags `d g i m s u y`, compilación `@comptime` (`compileRegex`/`staticRegex`) y generación AOT
  `@etsgen` (`defineRegex`). Un grupo que no participa en el match es `""`, no `undefined`
  (`m[1] === undefined` no compila; `m[1] || "x"` sí vale): el resultado de `exec` es `string[]`,
  con `re.lastMatchIndex`, `re.group("x")` y `re.lastIndices()` (todavía sin flag `v` ni
  propiedades Unicode `\p{…}`).
- Con `import RegExp from "estatic:regexp"` y sin escribir `null` en el programa, un `match` o
  `exec` sin resultado es `undefined`; en los demás casos es `null`, como en Node. Lo mismo vale
  para un `null` leído con `JSON.parse`, que solo es `null` si el programa lo escribe.
- Los operadores definidos en clases se buscan en el operando izquierdo; no se
  derivan `!=`, `+=` ni `o[i] = v`.

### Fallos conocidos

- Un tipo de objeto que se contiene a sí mismo por valor, también dentro de un array
  (`interface N { hijos: N[] }`), falla al generar C++ en modo por valor: usa `rc<N>[]` o
  `--ref-objects`, y en una unión recursiva `rc<A> | rc<B>`.
- El spread que añade campos que no están en ninguno de los objetos necesita el tipo anotado; sin él,
  `{ ...a, ...b }` tiene el tipo del que los tenga todos, o el del primero.

### Memoria y closures

- Con [`--ref-objects`](./docs/ref-objects.md) no se aplica nada de este apartado.
- Una closure que usa `this` o un préstamo no puede salir de su función (`E4210`). Las
  variables que modifica sí las comparte. Ver [`docs/closures.md`](./docs/closures.md).
- Lo que una closure solo lee se copia al crearla: no ve los cambios posteriores.

### WebAssembly (`--target wasm`)

El backend nativo WebAssembly 1.0 (`--target wasm`, sin herramientas externas) cubre
aritmética/bitwise, strings UTF-8, clases y herencia (`--inheritance --ref-objects`),
interfaces con despacho dinámico, arrays, `Map`/`Set`, `Optional`/`Result`, closures,
excepciones (`--exceptions`), `estatic:json`, `estatic:regexp`, generadores (`function*`),
`async`/`await`, `Promise` e interoperabilidad JS mediante el wrapper `.mjs` generado.

Límites propios de `--target wasm`:

- No incluye las librerías nativas dependientes del sistema operativo o `libuv`
  (`estatic:fs`, `estatic:net`, `estatic:tls`, `estatic:http`, `estatic:fetch`,
  `estatic:websocket`, `estatic:child_process`, `estatic:worker_threads`, `@cppgen`,
  `@dlexport`): reportan `WASM_UNSUPPORTED`.
- Algunos métodos avanzados de runtime todavía están solo en el backend C++ (si faltan, el
  compilador emite `WASM_UNSUPPORTED` indicando el método concreto).

### Runtime

- Sin streams tipo `ReadableStream`.
- `fetch` solo admite esquemas `http://` y `https://` (incluidas redirecciones), rechaza cabeceras con CR/LF/NUL y aplica un tiempo máximo de 30 s.
- Workers (`estatic:worker_threads`): sin `MessageChannel`, `transferList`,
  `SharedArrayBuffer` ni `Atomics`. `terminate()` no corta un bucle síncrono. Ver
  [`docs/workers.md`](./docs/workers.md).
- Drogon no decodifica la query igual que el servidor ligero; ver
  [`docs/http-limits.md`](./docs/http-limits.md).
- `race` no cancela las tareas perdedoras.

### Compilador

- El éxito de `--check` no garantiza que el IR o el backend admitan el programa
  (`IR_UNSUPPORTED`, `IR_CPP_UNSUPPORTED`, `WASM_UNSUPPORTED`).
- Sin source maps por columna entre `.ts` y C++.

---

## Cómo se mantiene este doc

`scripts/check-docs-sync.ts` (parte de `npm test`) comprueba que lo rechazado no
exista en el AST y que los ejemplos citados existan. Cada afirmación nueva debe
probarse con `etsc` antes de escribirla.
