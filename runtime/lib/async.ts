// Plazos y reintentos sobre promesas, como librería del runtime:
//
//   import { timeout, retry } from "estatic:async";
//   const r = await timeout(descargar(), 2000, "");        // "" si no acaba en 2 s
//   const n = await retry(intentar, 3, 100, -1);           // hasta 3 intentos
//
// Sin excepciones: el fallo se expresa con un valor, `sentinel`.

async function afterDelay<T>(ms: number, value: T): Promise<T> { await sleep(ms); return value; }

// Espera a `task`; si no termina en `ms` milisegundos, devuelve `sentinel`. La
// tarea no se cancela: sigue hasta el final y se descarta su resultado.
export async function timeout<T>(task: Promise<T>, ms: number, sentinel: T): Promise<T> {
  return await Promise.race([move(task), afterDelay<T>(ms, sentinel)]);
}

// Llama a `factory` hasta `times` veces, esperando `delayMs` entre intentos,
// mientras el resultado sea `sentinel` (T tiene que admitir `!=`). Con `times` 0
// no la llama.
export async function retry<T>(factory: () => Promise<T>, times: number, delayMs: number, sentinel: T): Promise<T> {
  for (let attempt: number = 0; attempt < times; attempt = attempt + 1) {
    const result: T = await factory();
    if (result != sentinel) return result;
    if (attempt < times - 1) await sleep(delayMs);
  }
  return sentinel;
}
