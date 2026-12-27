# Valores sin tipo conocido: `--any` y `--unknown`

| Bandera | En la configuración | Qué permite |
|---|---|---|
| `--unknown` | `"unknown": true` | Guardar cualquier valor en un `unknown`. Hay que comprobar qué es antes de usarlo, al compilar |
| `--any` | `"any": true` | Usar un `any` sin comprobarlo antes, como en JavaScript. Lo que falla, falla al ejecutar |

Van en `"compiler"` de `estatic.config.json`, y `--node` activa las dos. Cada módulo y cada librería usa las suyas.
Sin ellas, `any` y `unknown` no existen como tipos (`E2001`).

## `--unknown`

```ts
function size(v: unknown): number {
  if (typeof v === "string") return v.length;
  if (Array.isArray(v)) return v.length;
  if (typeof v === "object" && v !== null) return Object.keys(v).length;
  return 0;
}
const n = value as number;      // se comprueba al ejecutar
```

Estrechan `typeof`, `=== valor`, `=== null`, `instanceof`, `Array.isArray`, `"campo" in x`, `if (x)`,
`switch (typeof x)` y las funciones `x is T` y `asserts x is T`. Sin estrechar se puede comparar con `===`, imprimir,
pasar a `String(x)` y a `JSON.stringify`, y guardar en otro `unknown`. Lo demás es un error de compilación (`E4213`).

## `--any`

```ts
const cfg = JSON.parse(text);                    // any
cfg.server.port += 1; cfg.extra = { on: true };  // campos, índices, llamadas, operadores, bucles…
const server: Server = cfg.server;               // se comprueba aquí; server y cfg.server son el mismo objeto
```

- Leer un campo que no existe da `undefined`; leer de `undefined` lanza el `TypeError` de Node.
- Al pasar a un tipo (una variable, un argumento, un `return`) se comprueba el valor. Si no encaja, `TypeError` con el
  sitio: `se esperaba number en [0].n y hay string (app.ts:2)`. Con `--exceptions` se puede capturar.
- `{ … }` y `Record<string, any>` admiten campos nuevos. Un objeto de una clase, no: añadirle uno que no declara es un `TypeError`.
- Un parámetro de flecha o un `let` sin tipo es `any`, y `[]` sin tipo, `any[]`.
- `const n: any = 5` se compila como `number`, y `etsc migrate` lo escribe así. Solo ocurre con constantes cuyo valor es
  un número, un texto o un booleano.

## Con y sin `--ref-objects`

Con él, el objeto que entra en un `any` es el mismo, también para `===`. Sin él los objetos se copian al asignarlos: el
`any` guarda una copia y la comparten todos los `any` que salgan de ella.

## Diferencias con TypeScript

- Un `number[]` visto como `any` sigue siendo un `number[]`: `x.push("a")` es un `TypeError`, y no admite huecos. Lo mismo
  con un `string[]` sacado de un `any`, desde que se le da ese tipo, y con `Map` y `Set`.
- Un `(string | number)[]` no vale para un `string[]` que ya tenga su tipo: es un `TypeError`.
- `catch (e: any)` sigue siendo un `Error`: `e.message`, `e.name` y, con `--node-imports`, `e.code`.
- `Object.freeze(x)` no está. Los métodos de `Math` no se pueden guardar en un `any`: escribe `(n: number) => Math.floor(n)`.
- Un método de una clase se puede llamar por su nombre (`x.save()`), no por uno calculado (`x[name]()`), salvo que el
  programa lo nombre en otro sitio. `const f = x.save` conserva su `this`.
- `x.replace` y `x.split` con una expresión regular, y `x.match`, necesitan antes un tipo: `(x as string).match(…)`.
- `map.keys()`, `values()` y `entries()` sobre un `any` dan un array con lo que había en ese momento.
- Un parámetro de función normal necesita su `: any` escrito.
- El mensaje de `JSON.stringify` con un ciclo no enseña el camino, y `console.log` escribe `[Function (anonymous)]`.
- No están `eval`, `Proxy`, `with`, `X.prototype.y = …` ni `Object.defineProperty`.

## Coste

20 millones de vueltas con dos lecturas y una escritura de campo, con `--release`: 43 ms con el tipo, 612 ms con un
objeto de una clase en un `any` y 1160 ms con un `{ … }`. Un programa que no usa `any` ni `unknown` genera el C++ de siempre.

## Para otro backend

Un `any` es un valor con etiqueta de 16 bytes: qué hay (undefined, null, boolean, number, bigint, symbol, string, array, map,
set, objeto, función, promesa) y el dato, que es un número, un booleano o un puntero con contador. En el IR es el tipo `any`,
y `unknown`, `any[]` o `Record<string, any>` son ese mismo tipo. Cada operación es un `runtimeCall`; su `text` lleva lo que
no es un valor:

| Contrato | Operandos → resultado | `text` |
|---|---|---|
| `any.from`, `any.to` | valor de un tipo → any, y al revés comprobado | el sitio, para el mensaje |
| `any.get`, `any.set` | objeto (y valor) | el campo |
| `any.index`, `any.put`, `any.has`, `any.delete` | objeto, clave (y valor); `has`, clave y objeto | |
| `any.method`, `any.call` (y `…All`, con una lista) | objeto o función, y argumentos | el nombre y el texto de la llamada |
| `any.binary`, `any.test`, `any.unary` | operandos → any, boolean o any | el operador; `==~` y `!=~` son `==` y `!=` sin estrechar |
| `any.is`, `any.instance`, `any.truthy`, `any.typeof` | valor → boolean o string | lo que se pregunta |
| `any.array`, `any.object` | elementos → any | `v` o `s` (se expande) por elemento; las claves van en `names` |
| `any.iterate`, `any.step`, `any.current` | recorrido | `of` o `in` |
| `any.await`, `any.promise`, `any.all`, `any.race`… | promesas | |
| `any.text`, `any.number`, `any.absent`, `any.destructure`, `any.print`, `any.static` | conversiones, `undefined`/`null`, `Object.*` | |

Los métodos que se llaman por su nombre van en `dispatches`, con el tipo `any` como interfaz. En C++ todo está en
`runtime/ets_any.hpp` y, las promesas, en `runtime/ets_any_async.hpp`.
