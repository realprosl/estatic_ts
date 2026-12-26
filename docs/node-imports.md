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
| `buffer` | `Buffer.from`, `concat`, `byteLength`; `toString`, `length`, `equals` |
| `timers/promises` | `setTimeout` |
| `dns/promises` | `lookup` (la primera dirección IPv4) |
| `worker_threads` | El de [`estatic:worker_threads`](./workers.md) |

Sin import están `process`, `Buffer` y `JSON`. `url` y `dns/promises` necesitan `--exceptions`. Otro
módulo de Node da `E2112`, y un nombre que falte dentro de uno, un error que dice cuál.

## Diferencias con Node

- `readFileSync(p)` sin codificación da un `Buffer` de verdad, pero con lo justo: no se indexa
  (`b[0]`), no se concatena a un string sin `toString()` y no se imprime.
- `process.argv[0]` y `process.argv[1]` son el ejecutable, como en un programa empaquetado con Node.
  `process.argv[2]` es `string | undefined` si el código pregunta si está (`??`, `||`, `!x`, `if (x)`);
  si no, un argumento que falta termina el programa.
- `mkdirSync` no devuelve la primera carpeta creada.
- En `spawnSync`, `status` y `signal` son `undefined` donde Node da `null`.
- Los trozos de `stdout.on("data")` de `spawn`, de `process.stdin` y del cuerpo de una petición son
  strings, no `Buffer`. El cuerpo se lee entero antes de llamar al servidor.
- `JSON.parse` comprueba que el texto encaja con el tipo pedido, y si no lanza un `SyntaxError`; el
  mensaje no es el de Node.
- `res.writeHead` no devuelve la respuesta: `res.writeHead(200).end()` se escribe en dos líneas.
- Lo que limita al dialecto limita también aquí: `for (const x of lista) x.campo = 1` modifica una copia, y
  `{ ...a, ...b }` no compila si un campo es opcional en `b` y obligatorio en el resultado.
- No están las versiones con callback de `fs` ni de `child_process`, los streams, ni el cliente de `http`.

Por dentro, la tabla de módulos y los ajustes del árbol están en
[`compiler/modules/node-imports.ts`](../compiler/modules/node-imports.ts), y las librerías con la forma de
Node en `runtime/lib/node/`.
