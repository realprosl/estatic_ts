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
| `fs` | `readFileSync` (también con el descriptor: `readFileSync(0, "utf8")`), `writeFileSync`, `appendFileSync`, `existsSync`, `mkdirSync`, `readdirSync` (`recursive`, `withFileTypes`), `statSync`, `lstatSync`, `rmSync`, `rmdirSync`, `unlinkSync`, `renameSync`, `copyFileSync`, `cpSync`, `accessSync`, `chmodSync`, `symlinkSync`, `readlinkSync`, `realpathSync`, `mkdtempSync`, `truncateSync`, `utimesSync`, `openSync`, `readSync`, `writeSync`, `closeSync`, `watch`, `constants`, `promises` |
| `fs/promises` | Las operaciones asíncronas con promesas |
| `path`, `path/posix` | Todo menos `win32` y `matchesGlob` |
| `process` | `argv`, `env`, `exit`, `exitCode`, `cwd`, `chdir`, `pid`, `ppid`, `platform`, `arch`, `execPath`, `uptime`, `kill`, `memoryUsage`, `hrtime.bigint`, `nextTick`, `version`, `versions`, `stdin`, `stdout`, `stderr` |
| `child_process` | `execSync`, `execFileSync`, `spawnSync` (`cwd`, `env`, `input`, `stdio`, `shell`, `encoding`) y `spawn` sin opciones |
| `os` | `EOL`, `platform`, `type`, `arch`, `release`, `hostname`, `homedir`, `tmpdir`, `userInfo`, `totalmem`, `freemem`, `uptime`, `loadavg`, `availableParallelism`… |
| `http` | El servidor: `createServer`, `listen`, `close`, `address`; `req.method`, `url`, `headers`, `on("data" \| "end")`; `res.writeHead`, `setHeader`, `statusCode`, `write`, `end`, `on("finish")` |
| `net` | `createServer`, `connect`, `createConnection`, `Socket`, `Server`, `isIP`, `isIPv4`, `isIPv6` |
| `tls` | `connect`, `TLSSocket` |
| `url` | `URL` (`canParse`, `parse`), `URLSearchParams`, `fileURLToPath`, `pathToFileURL`, `encodeURI`, `decodeURI`, `encodeURIComponent`, `decodeURIComponent` |
| `querystring` | `parse`, `stringify`, `escape`, `unescape`, `decode`, `encode` |
| `buffer` | `Buffer.from` (`string`, `Buffer`, `Uint8Array`, `number[]`), `alloc`, `allocUnsafe`, `concat`, `byteLength`, `isBuffer`; `toString`, `toUint8Array`, `length`, `equals`, `compare`, `subarray` y `slice` (vistas de la misma memoria), `copy`, `at`, `indexOf`, `includes`, `write`, `fill`, lectura/escritura de enteros, `Float` y `Double` BE/LE. Con `--exceptions`, un índice o un valor fuera de rango lanza el `RangeError` de Node; sin ella, termina el programa |
| `timers`, `timers/promises` | `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`, `setImmediate`, `clearImmediate`, `queueMicrotask`, `Timeout` (`ref`/`unref`/`hasRef`) |
| `perf_hooks` | `performance` (`now`, `timeOrigin`, `mark`, `measure`, `clearMarks`), `Performance`, `PerformanceEntry` |
| `zlib` | `gzipSync`, `gunzipSync`, `deflateSync`, `inflateSync`, `deflateRawSync`, `inflateRawSync`, `unzipSync`, `constants` |
| `stream`, `stream/web`, `stream/promises` | `Readable`, `Writable`, `Transform`, `PassThrough`, `pipeline`; Web Streams `ReadableStream`, `WritableStream`, `TransformStream` |
| `dns`, `dns/promises` | `lookup` (callback y promesa, primera dirección IPv4) |
| `events` | `EventEmitter`: `on`, `once`, `off`, `prependListener`, `emit` (hasta 4 valores), `listenerCount`, `eventNames`, `removeAllListeners`, `once(emitter, event)`; `class X extends EventEmitter` |
| `crypto` | `createHash`, `createHmac` (`md5`, `sha1`, `sha256`, `sha512`), `createCipheriv`, `createDecipheriv` (`aes-128/256-cbc/ctr/gcm`), `pbkdf2Sync`, `scryptSync`, `randomBytes`, `randomInt`, `randomUUID`, `getRandomValues`, `timingSafeEqual`, `webcrypto` |
| `util` | `inspect` (sin opciones), `format`, `promisify` (funciones de 0 a 2 argumentos y un callback), `isDeepStrictEqual`, `parseArgs` |
| `assert`, `assert/strict` | `assert(x)`, `ok`, `equal`, `strictEqual`, `deepEqual`, `deepStrictEqual` y sus contrarios, `throws`, `doesNotThrow`, `rejects`, `match`, `doesNotMatch`, `fail` |
| `readline`, `readline/promises` | `createInterface`: `for await`, `on("line" \| "close")`, `question`, `close` |
| `worker_threads` | El de [`estatic:worker_threads`](./workers.md) |
| `test` | `test`, `it`, `describe`, `before`, `after`, `beforeEach`, `afterEach` |

Sin import están `process`, `Buffer`, `JSON` y las globales listadas abajo. `zlib`, `net`, `tls`, `dns`, `dns/promises`, `events`, `crypto`, `util`, `assert` y `test` necesitan `--exceptions`. Otro
módulo de Node da `E2112`, y un nombre que falte dentro de uno, un error que dice cuál.

## Diferencias con Node

- `readFileSync(p)` sin codificación da un `Buffer` de verdad, pero no se indexa directamente
  (`b[0]`): usa `b.at(0)` o `b.readUInt8(0)` (o `b.toUint8Array()`).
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
- No están las versiones con callback de `fs` ni de `child_process`, ni el cliente de `http`.

Por dentro, la tabla de módulos y los ajustes del árbol están en
[`compiler/modules/node-imports.ts`](../compiler/modules/node-imports.ts), las librerías puras de Estatic
en `runtime/lib/` (`estatic:timers`, `estatic:encoding`, `estatic:url`, `estatic:perf`, `estatic:events`,
`estatic:stream`, `estatic:async`, `estatic:fetch`, `estatic:websocket`…) y las fachadas de Node en
`runtime/lib/node/`.

## Globales

En el dialecto base estas APIs viven en sus módulos `estatic:*` (sin contaminar el ámbito global).
Con `--node` / `--node-imports` se inyectan automáticamente cuando el código las usa sin declararlas:

- `process`, `Buffer`, `JSON`, `Date` (`estatic:date`), `structuredClone`
- `clearTimeout`, `clearInterval`, `setImmediate`, `clearImmediate`, `queueMicrotask` (`estatic:timers`)
- `TextEncoder`, `TextDecoder`, `atob`, `btoa` (`estatic:encoding`)
- `URL`, `URLSearchParams`, `encodeURI`, `decodeURI`, `encodeURIComponent`, `decodeURIComponent` (`estatic:url`)
- `AbortController`, `AbortSignal` (`estatic:async`)
- `performance` (`estatic:perf`)
- `Event`, `CustomEvent`, `EventTarget` (`estatic:events`)
- `ReadableStream`, `WritableStream`, `TransformStream` (`estatic:stream`)
- Con `--exceptions`: `fetch`, `Headers`, `Request`, `Response`, `Blob`, `FormData` (`estatic:fetch`), `WebSocket` (`estatic:websocket`) y `crypto` (`node:crypto`). El cuerpo de una petición HTTP se puede leer con `for await (const parte of req)`.

