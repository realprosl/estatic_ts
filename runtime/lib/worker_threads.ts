// node:worker_threads como librería del runtime (#445):
//
//   import { Worker } from "estatic:worker_threads";
//   const worker = new Worker("./suma.worker.ts", { workerData: 1000000 });
//   worker.on("message", (total: number) => { console.log(total); });
//   worker.on("exit", (code: number) => { console.log("fin", code); });
//
//   // suma.worker.ts
//   import { parentPort, workerData } from "estatic:worker_threads";
//   const limit: number = workerData as number;
//   parentPort?.postMessage(limit * 2);
//
// Cada worker es un hilo con su bucle de eventos y sus propias variables de módulo, y va
// dentro del mismo binario. Los mensajes se copian: nada se comparte entre hilos.
// Diferencias con Node y detalles: docs/workers.md.

@include("runtime/lib/worker_threads.hpp")
import { Error, BaseError } from "../prelude/error";

@cpp_native("ets_worker_lib::workerStart") function workerStart<O>(filename: string, options: O): number;
@cpp_native("ets_worker_lib::workerSend") function workerSend<T>(id: number, value: T): void;
@cpp_native("ets_worker_lib::workerListen") function workerListen<T>(id: number, event: string, once: boolean, listener: (value: T) => void): void;
@cpp_native("ets_worker_lib::workerListen") function workerNotice<T>(id: number, event: string, once: boolean, listener: (value: T) => void): void;
@cpp_native("ets_worker_lib::workerOnline") function workerOnline(id: number, once: boolean, listener: () => void): void;
@cpp_native("ets_worker_lib::workerForget") function workerForget(id: number, event: string): void;
@cpp_native("ets_worker_lib::workerTerminate") function workerTerminate(id: number): Promise<number>;
@cpp_native("ets_worker_lib::workerReference") function workerReference(id: number, wanted: boolean): void;
@cpp_native("ets_worker_lib::portSend") function portSend<T>(value: T): void;
@cpp_native("ets_worker_lib::portListen") function portListen<T>(event: string, once: boolean, listener: (value: T) => void): void;
@cpp_native("ets_worker_lib::portListen") function portNotice<T>(event: string, once: boolean, listener: (value: T) => void): void;
@cpp_native("ets_worker_lib::portForget") function portForget(event: string): void;
@cpp_native("ets_worker_lib::portClose") function portClose(): void;
@cpp_native("ets_worker_lib::fail") function nativeFail(message: string): void;
@cpp_native("ets_worker_lib::isMain") function nativeIsMain(): boolean;
@cpp_native("ets_worker_lib::threadId") function nativeThreadId(): number;

export class Worker {
  threadId: number;
  // La ruta tiene que conocerse al compilar: un texto literal relativo a este fichero o
  // __filename. Opciones: workerData, name y resourceLimits: { stackSizeMb }.
  constructor(filename: string) { this.threadId = workerStart<number>(filename, 0); }
  constructor<O>(filename: string, options: O) { this.threadId = workerStart<O>(filename, options); }
  on<T>(event: "message", listener: (value: T) => void): Worker { workerListen<T>(this.threadId, "message", false, listener); return this; }
  on(event: "messageerror", listener: (error: Error) => void): Worker { workerNotice<string>(this.threadId, "messageerror", false, (message: string): void => { listener(new BaseError(message)); }); return this; }
  on(event: "online", listener: () => void): Worker { workerOnline(this.threadId, false, listener); return this; }
  on(event: "error", listener: (error: Error) => void): Worker { workerNotice<string>(this.threadId, "error", false, (message: string): void => { listener(new BaseError(message)); }); return this; }
  on(event: "exit", listener: (code: number) => void): Worker { workerNotice<number>(this.threadId, "exit", false, listener); return this; }
  once<T>(event: "message", listener: (value: T) => void): Worker { workerListen<T>(this.threadId, "message", true, listener); return this; }
  once(event: "messageerror", listener: (error: Error) => void): Worker { workerNotice<string>(this.threadId, "messageerror", true, (message: string): void => { listener(new BaseError(message)); }); return this; }
  once(event: "online", listener: () => void): Worker { workerOnline(this.threadId, true, listener); return this; }
  once(event: "error", listener: (error: Error) => void): Worker { workerNotice<string>(this.threadId, "error", true, (message: string): void => { listener(new BaseError(message)); }); return this; }
  once(event: "exit", listener: (code: number) => void): Worker { workerNotice<number>(this.threadId, "exit", true, listener); return this; }
  removeAllListeners(event: string): Worker { workerForget(this.threadId, event); return this; }
  postMessage<T>(value: T): void { workerSend<T>(this.threadId, value); }
  // Cooperativo: surte efecto cuando el worker vuelve a su bucle de eventos (o en un await).
  terminate(): Promise<number> { return workerTerminate(this.threadId); }
  ref(): void { workerReference(this.threadId, true); }
  unref(): void { workerReference(this.threadId, false); }
}

export class MessagePort {
  // Mientras escucha "message", el worker sigue vivo hasta close() o terminate().
  on<T>(event: "message", listener: (value: T) => void): MessagePort { portListen<T>("message", false, listener); return this; }
  on(event: "messageerror", listener: (error: Error) => void): MessagePort { portNotice<string>("messageerror", false, (message: string): void => { listener(new BaseError(message)); }); return this; }
  once<T>(event: "message", listener: (value: T) => void): MessagePort { portListen<T>("message", true, listener); return this; }
  removeAllListeners(event: string): MessagePort { portForget(event); return this; }
  postMessage<T>(value: T): void { portSend<T>(value); }
  close(): void { portClose(); }
}

// El tipo lo pone quien lo lee: workerData as number.
export class WorkerData { }

export const isMainThread: boolean = nativeIsMain();
export const threadId: number = nativeThreadId();
export const parentPort: MessagePort | undefined = isMainThread ? undefined : new MessagePort();
export const workerData: WorkerData = new WorkerData();

// Sin excepciones: un worker que no puede seguir llama a fail. El padre recibe "error" y
// después "exit" con código 1.
export function fail(error: Error): void { nativeFail(error.message); }
