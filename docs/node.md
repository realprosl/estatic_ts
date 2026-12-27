# Si vienes de Node o Bun: `--node`

```bash
etsc run app.ts --node
```

`--node` compila TypeScript escrito para Node sin cambiarlo. En un proyecto se pone en
`estatic.config.json`, y `etsc init --node mi-app` lo crea ya así:

```json
"compiler": { "node": true }
```

No hace nada por sí misma: activa estos modos, y cada uno se puede usar por separado.

| Bandera | En la configuración | Qué hace |
|---|---|---|
| [`--exceptions`](../README.md#excepciones---exceptions) | `exceptions` | `throw`, `try`, `catch` y `finally` |
| [`--ref-objects`](./ref-objects.md) | `refObjects` | Los objetos se comparten al asignarlos, en vez de copiarse |
| [`--infer-returns`](../README.md#tipos-de-retorno-deducidos---infer-returns) | `inferReturns` | Deduce el tipo de retorno que no está escrito |
| [`--node-imports`](./node-imports.md) | `nodeImports` | `node:fs`, `path`, `process`, `http`… |
| [`--inheritance`](./inheritance.md) | `inheritance` | `class B extends A` |
| [`--any`](./any.md) | `any` | Valores que se comprueban al ejecutar |
| [`--unknown`](./any.md) | `unknown` | Valores que hay que comprobar antes de usarlos |

Para quitar uno en un proyecto con `node`, ponlo a `false`:

```json
"compiler": { "node": true, "nodeImports": false }
```

Cada librería usa los modos de su propio `estatic.config.json`.

## Qué no compila

- **Paquetes de npm.** `node_modules` no se busca. Una dependencia pequeña en TypeScript se puede
  copiar al proyecto; para otras hay [librerías de Estatic](./repositories.md).
- **Código que cambia de forma al ejecutar:** `eval`, `Proxy`, añadir a un objeto de una clase campos que no
  declara, `require` con una ruta calculada.
- **Los módulos de Node que faltan** en [la tabla](./node-imports.md#módulos): dan `E2112`.
- Lo demás está en [LIMITATIONS.md](../LIMITATIONS.md).

Y hay código que compila, pero se comporta distinto:

- **Leer una lista más allá del final** (`tokens[i]` con `i` fuera) termina el programa con un mensaje. En
  Node da `undefined`. Usa `tokens.at(i)`, que es `T | undefined`. También es `T | undefined` donde ese es el tipo
  escrito (`const t: Token | undefined = tokens[i]`, un `return` con ese tipo, `tokens[i] ?? otro`). Lo mismo con `registro[clave]` donde hace
  falta un valor y la clave no está.
- **Dos objetos que se apuntan entre sí** no se liberan hasta que acaba el programa.
- Las diferencias de cada modo están en su guía: [objetos](./ref-objects.md#diferencias-con-typescript),
  [imports](./node-imports.md#diferencias-con-node) y [herencia](./inheritance.md).

## Dos caminos

- **Dejar el código como está** y compilar con `--node`. Sigue funcionando también en Node.
- **Pasarlo al dialecto** con `etsc migrate entrada.ts`: escribe los tipos de retorno y cambia los
  imports de Node por los de `estatic:`. El programa resultante copia los objetos, usa `Result` en
  vez de excepciones y no necesita banderas.

## En el editor

`etsc init --node` pone `"types": ["node"]` en `tsconfig.json`. Los tipos se instalan una vez con
`npm install -D @types/node`.
