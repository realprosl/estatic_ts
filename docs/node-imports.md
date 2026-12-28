# Código de Node: `--node-imports`

Con `etsc build --node-imports`, o en `estatic.config.json`:

```json
"compiler": { "nodeImports": true, "exceptions": true }
```

el compilador entiende los imports de Node sin cambiar el código:

```ts
import fs, { readFileSync } from "node:fs";
import path from "path";

try { console.log(readFileSync(path.join(process.cwd(), process.argv[2] ?? "a.txt"), "utf8")); }
catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") console.error("no está"); else throw e; }
```

Valen todas las formas de import: por defecto, con nombres, con alias, `import * as fs` e
`import type`, con `node:` o sin él. Cada librería conserva el modo de su propio
`estatic.config.json`, igual que con [`exceptions`](../README.md#excepciones---exceptions).

## Con y sin `--exceptions`

Con las dos opciones, lo que en Node lanza, lanza: `readFileSync(p, "utf8")` da un string o lanza
un `Error` con el mensaje de Node y sus campos `code`, `errno`, `syscall` y `path`; igual con
`await readFile(p, "utf8")`. En un `catch` se llega a ellos con `e as NodeJS.ErrnoException`,
con `catch (e: any)` o con `(e as any).code`.

Solo con `--node-imports`, `fs`, `fs/promises`, `child_process` y `JSON.parse` son los de `estatic:*`: lo
que puede fallar devuelve `Result<T, Error>` y las opciones son las de esas librerías.

## Módulos

| Módulo | Qué hay |
|---|---|
| `fs` | `readFileSync` (también con el descriptor: `readFileSync(0, "utf8")`), `writeFileSync`, `appendFileSync`, `existsSync`, `mkdirSync`, `readdirSync` (`recursive`, `withFileTypes`), `statSync`, `lstatSync`, `rmSync`, `rmdirSync`, `unlinkSync`, `renameSync`, `copyFileSync`, `cpSync`, `accessSync`, `chmodSync`, `symlinkSync`, `readlinkSync`, `realpathSync`, `mkdtempSync`, `truncateSync`, `utimesSync`, `constants`, `promises` |
| `fs/promises` | Las mismas, con promesas |
| `path`, `path/posix` | Todo menos `win32` y `matchesGlob` |
| `process` | `argv`, `env`, `exit`, `exitCode`, `cwd`, `pid`, `ppid`, `platform`, `arch`, `execPath`, `uptime`, `stdin`, `stdout`, `stderr` |
| `child_process` | `execSync`, `execFileSync`, `spawnSync` (`cwd`, `env`, `input`, `stdio`, `shell`, `encoding`) y `spawn` sin opciones |
| `os` | `EOL`, `platform`, `type`, `arch`, `release`, `hostname`, `homedir`, `tmpdir`, `userInfo`, `totalmem`, `freemem`, `uptime`, `loadavg`, `availableParallelism`… |
| `http` | El servidor: `createServer`, `listen`, `close`, `address`; `req.method`, `url`, `headers`, `on("data" \| "end")`; `res.writeHead`, `setHeader`, `statusCode`, `write`, `end`, `on("finish")` |
| `url` | `fileURLToPath`, `pathToFileURL` |
| `buffer` | `Buffer.from`, `alloc`, `allocUnsafe`, `concat`, `byteLength`, `isBuffer`; `toString`, `length`, `equals`, `compare`, `subarray` y `slice` (vistas de la misma memoria), `copy`, `at`, `indexOf`, `includes`, `readInt`/`readUInt` de 8, 16 y 32 bits, `writeInt8` y `writeUInt` de 8, 16 y 32 bits. Con `--exceptions`, un índice o un valor fuera de rango lanza el `RangeError` de Node; sin ella, termina el programa |
| `timers/promises` | `setTimeout` |
| `dns/promises` | `lookup` (la primera dirección IPv4) |
| `events` | `EventEmitter`: `on`, `once`, `off`, `prependListener`, `emit` (hasta 4 valores), `listenerCount`, `eventNames`, `removeAllListeners`; `class X extends EventEmitter` |
| `crypto` | `createHash` y `createHmac` (`md5`, `sha1`, `sha256`, `sha512`), `randomBytes`, `randomInt`, `randomUUID`, `timingSafeEqual` |
| `util` | `inspect` (sin opciones), `format`, `promisify` (funciones de 0 a 2 argumentos y un callback), `isDeepStrictEqual` |
| `assert`, `assert/strict` | `assert(x)`, `ok`, `equal`, `strictEqual`, `deepEqual`, `deepStrictEqual` y sus contrarios, `throws`, `doesNotThrow`, `rejects`, `match`, `doesNotMatch`, `fail` |
| `readline` | `createInterface`: `for await`, `on("line" \| "close")`, `question`, `close`. `readline/promises`: `question` |
| `worker_threads` | El de [`estatic:worker_threads`](./workers.md) |

Sin import están `process`, `Buffer` y `JSON`. `url`, `dns/promises`, `events`, `crypto`, `util` y `assert` necesitan `--exceptions`. Otro
módulo de Node da `E2112`, y un nombre que falte dentro de uno, un error que dice cuál.

## Diferencias con Node

- `readFileSync(p)` sin codificación da un `Buffer` de verdad, pero con lo justo: no se indexa
  (`b[0]`), no se concatena a un string sin `toString()` y no se imprime.
- `process.argv[0]` y `process.argv[1]` son el ejecutable, como en un programa empaquetado con Node.
  `process.argv[2]` es `string | undefined` si el código pregunta si está (`??`, `||`, `!x`, `if (x)`);
  si solo se imprime, sale `undefined`; en los demás casos un argumento que falta termina el programa.
  Lo mismo con `const [, , archivo] = process.argv`.
- `mkdirSync` no devuelve la primera carpeta creada.
- En `events`, cada oyente escribe el tipo de lo que recibe (`e.on("x", (n: number) => …)`), o se toma de
  `new EventEmitter<{ x: [number] }>()`. Que encaje con lo que pasa `emit` se comprueba al ejecutar: si no,
  el programa termina con un mensaje. `off` necesita una función guardada en una constante o declarada con
  `function` en el mismo fichero. En una clase que extiende `EventEmitter`, `on` y `off` no se encadenan.
- `assert.strictEqual` de dos objetos falla salvo que sean el mismo `rc<T>`: usa `deepStrictEqual`, cuyo
  mensaje enseña los dos valores en vez de las líneas que cambian. `throws(f, MiError)` con una clase no compila.
- `readline` solo lee la entrada estándar, y mientras espera una línea no avanzan los temporizadores.
- Los trozos de `stdout.on("data")` de `spawn`, de `process.stdin` y del cuerpo de una petición son
  strings, no `Buffer`. El cuerpo se lee entero antes de llamar al servidor, sin límite de tamaño: si el
  servidor es público, ponle delante un proxy que lo limite.
- `JSON.parse` comprueba que el texto encaja con el tipo pedido, y si no lanza un `SyntaxError`; el
  mensaje no es el de Node.
- `res.writeHead` no devuelve la respuesta: `res.writeHead(200).end()` se escribe en dos líneas.
- Lo que limita al dialecto limita también aquí: `for (const x of lista) x.campo = 1` modifica una copia.
- No están las versiones con callback de `fs` ni de `child_process`, los streams, ni el cliente de `http`.

Por dentro, la tabla de módulos y los ajustes del árbol están en
[`compiler/modules/node-imports.ts`](../compiler/modules/node-imports.ts), y las librerías con la forma de
Node en `runtime/lib/node/`.

## Globales

Sin importarlas, como en Node: `process`, `Buffer`, `JSON`, `Date` (la clase de `estatic:date`), `structuredClone` y, con
excepciones, `URL`, `URLSearchParams` y `fetch`. `new URLSearchParams(…)` acepta un texto; la respuesta de `fetch` tiene
`status`, `ok`, `headers` y `text()`. El cuerpo de una petición se puede leer con `for await (const parte of req)`.
