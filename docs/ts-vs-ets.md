# TypeScript frente a ETS

Este documento sirve de inventario para portar código TypeScript a ETS, el
dialecto estático (#161). Responde a tres preguntas: qué se acepta igual, qué
cambia y qué no tiene traducción. El detalle de cada forma sigue en
[`LIMITATIONS.md`](../LIMITATIONS.md) y en los documentos enlazados.

`etsc convert entrada.ts [-o salida.ets]` hace ya parte del trabajo: lo marcado
**(convert)** abajo. Lo demás lo señala su informe.

## Se acepta igual

- Sintaxis de expresiones y sentencias: operadores (incluidos `===`, `!==` y
  `>>>`), plantillas (también con etiqueta), destructuring anidado y con rest,
  spread de objetos y arrays, `for…of`, `for await`, `switch`, generadores
  (`function*`, `yield*`, `async function*`) y `arguments`.
- Clases sin herencia, interfaces estructurales, genéricos, uniones,
  intersecciones, tuplas (también con rest), tipos literales, `keyof` y `T[K]`.
- Sobrecargas al estilo TS (firmas sin cuerpo y una implementación), `<T>x` y
  `x as T`.
- Módulos ES: `import`/`export` en todas sus formas e
  `const m = await import("ruta")`.
- `Map`, `Set`, `Promise`, `async`/`await`, `BigInt`, `ArrayBuffer`, los
  TypedArray, `DataView`, `WeakRef`, `WeakMap` y `WeakSet`.

## Cambia

| TypeScript | ETS | |
|---|---|---|
| Retorno implícito: `function f(x: number) { return x + 1; }` | Retorno explícito: `function f(x: number): number { … }` (E1002) | **(convert)** se infiere con el checker; métodos y `async` (`Promise<T>`) incluidos |
| `import fs from "node:fs"` / `"fs"` | `import fs from "estatic:fs"` | **(convert)** si existe la librería `estatic:<nombre>` |
| Globales de Node (`process`, `fs`, `fetch`, `http`…) | Librerías `estatic:*` importadas; los únicos globales son los del núcleo (consola, tipos base, `ref`/`move`, bucle de eventos) | Ver [`README.md`](../README.md) |
| Campo sin tipo: `count = 0` | Campo con tipo: `count: number = 0` (E1001) | Pendiente en convert |
| Parámetro sin tipo (`any` implícito) | Tipo explícito | Pendiente en convert |
| `throw` / `try` / `catch` | `Result<T, E>` y `ok`/`err` | Manual |
| Unión etiquetada con `switch (x.kind)` | Igual, o `match(v, "kind", [when(…)])` | Opcional ([`match-syntax.md`](./match-syntax.md)) |
| Referencias compartidas implícitas | Copia por defecto; `ref<T>`, `move()` y `rc<T>`/`T^` cuando se quiere compartir | Manual ([`memory-model.md`](./memory-model.md)) |

## No tiene traducción

Esto es la frontera del dialecto (ver «Rechazado por diseño» en
`LIMITATIONS.md`). El convertidor lo deja en el informe:

- Herencia (`extends`/`implements` de clases): se usa composición e interfaces.
- `any`, `unknown` y `Object` como tipos dinámicos: se usan `JsonValue` o tipos explícitos.
- `eval`, prototipos y métodos añadidos a una clase después de declararla.
- Lifetimes: préstamos devueltos o guardados en campos.
- Paquetes de npm sin equivalente en `estatic:*` (un binding de C/C++ puede
  cubrirlos: ver [`native-include-cppgen.md`](./native-include-cppgen.md)).

## etsc convert

```sh
etsc convert app.ts -o app.ets   # sin -o, el resultado sale por la salida estándar
```

1. Corrige los imports de Node que tienen librería `estatic:*` con el mismo nombre.
2. Analiza con el parser en modo «inferir retornos» y escribe el tipo de retorno
   que deduce el checker en cada función o método que no lo tiene.
3. Comprueba el resultado como `etsc --check`. Por la salida de errores lista lo
   que ha cambiado (`convertido: …`) y lo que queda (`pendiente: línea N: código: …`).
   Sale con 0 si el resultado compila y con 1 si queda algo por resolver.

Siguientes fases (#161): campos y parámetros sin tipo, tabla de equivalencias
de la biblioteca estándar, proyectos completos (`tsconfig.json` →
`estatic.config.json`) y la acción «convertir este fichero» en el LSP.
