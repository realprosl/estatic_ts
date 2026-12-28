# Workers: `estatic:worker_threads`

Hilos de verdad con la API de `node:worker_threads`. El worker es otro fichero del
proyecto que se compila dentro del mismo binario.

```ts
// main.ts
import { Worker } from "estatic:worker_threads";

const worker = new Worker("./sum.worker.ts", { workerData: 1000000 });
worker.on("message", (total: number) => { console.log(total); });
worker.on("error", (error: Error) => { console.log(error.message); });
worker.on("exit", (code: number) => { console.log("fin " + code); });
```

```ts
// sum.worker.ts
import { parentPort, workerData } from "estatic:worker_threads";

const limit = workerData as number;
let total = 0;
for (let i = 0; i < limit; i++) total += i;
parentPort?.postMessage(total);
```

También vale un solo fichero, con `new Worker(__filename)` e `isMainThread`.

Cada hilo tiene su bucle de eventos y **sus propias variables de módulo**: cambiar una
global en un worker no la cambia en los demás. El worker termina cuando no le queda
trabajo ni escucha mensajes.

## API

| | |
|---|---|
| `new Worker(ruta, { workerData, name, resourceLimits: { stackSizeMb } })` | Arranca el hilo. Las opciones se escriben en la propia llamada |
| `worker.on(evento, f)`, `worker.once(evento, f)` | `online`, `message`, `messageerror`, `error`, `exit` |
| `worker.removeAllListeners(evento)` | Quita los oyentes de ese evento |
| `worker.postMessage(valor)`, `worker.threadId` | |
| `worker.terminate()` | Promesa con el código de salida (1) |
| `worker.ref()`, `worker.unref()` | Si el programa espera o no a este worker |
| `parentPort?.on("message", f)`, `.once`, `.postMessage(valor)`, `.close()` | El lado del worker. Mientras escucha, el worker sigue vivo |
| `workerData as T`, `isMainThread`, `threadId` | |
| `fail(error)` | Acaba el worker: el programa recibe `error` y luego `exit` con código 1 |

`exitProcess(código)` dentro de un worker acaba solo su hilo, como `process.exit` en Node: lo que quede por hacer no se ejecuta, tampoco los `catch` ni los `finally`.

## Mensajes

Los valores se **copian**: números, textos, booleanos, arrays, tuplas, `Map`, `Set`,
opcionales, uniones y objetos con esos campos. De una clase pasan los campos. El receptor
puede declarar su propia interfaz, y los campos que no declara se ignoran.

El compilador comprueba los tipos de los dos lados:

| Código | Cuándo |
|---|---|
| `E2110` | La ruta no se conoce al compilar o el fichero no existe |
| `E2111` | Opción no admitida (`eval`, `argv`, `env`, otros `resourceLimits`) |
| `E2112` | El tipo enviado no encaja con el que espera el otro hilo |
| `E2113` | El valor no se puede copiar: una función, `rc`, `ptr`, una promesa |

Con varios ficheros de worker distintos no se sabe a cuál pertenece cada variable:
`E2112` salta solo si el tipo no encaja con ninguno. Si aun así llega un mensaje que no
encaja, se emite `messageerror` (o se avisa por stderr si nadie lo escucha).

## Diferencias con Node

- **La ruta es relativa al fichero que crea el worker**, no al directorio actual, y tiene
  que ser un texto literal o `__filename`.
- **`error` solo llega con `fail(error)`**. Un fallo como un índice fuera de rango, o una
  excepción sin capturar con `--exceptions`, termina el programa entero.
- **`terminate()` es cooperativo**: surte efecto en el siguiente `await` del nivel superior
  o al volver al bucle de eventos. No corta un bucle síncrono.
- Con `exitProcess` o `fail`, lo que hubiera en la pila del hilo no se libera.
- `console.log` de un worker escribe directamente: cada línea sale entera, pero el orden
  entre hilos no está garantizado.
- `off(evento, f)` no existe: las funciones no se pueden comparar.
- `parentPort` es `undefined` en el hilo principal, no `null`.
- Un import que solo trae tipos no ejecuta el módulo, como en TypeScript.
- No hay todavía `MessageChannel`, `transferList`, `SharedArrayBuffer`, `Atomics`,
  `BroadcastChannel` ni `stdin`/`stdout` por worker. No se combina con `--shared`.
