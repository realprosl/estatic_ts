// node:util con --node-imports: inspect, format, promisify e isDeepStrictEqual.
@include("runtime/lib/node/util.hpp")
@cpp_native("ets_node::utilInspect") function nativeInspect<T>(value: T): string;
@cpp_native("ets_node::utilEqual") function nativeEqual<T>(a: T, b: T): boolean;
@cpp_native("ets_node::formatText") export function format<...A>(text: string, ...values: A): string;

export function inspect<T>(value: T): string { return nativeInspect<T>(value); }
export function isDeepStrictEqual<T>(a: T, b: T): boolean { return nativeEqual<T>(a, b); }

// promisify(f): f recibe al final un callback (error, valor), y pasa a devolver una promesa.
export function promisify<T>(run: (done: (error: Error | null, value: T) => void) => void): () => Promise<T> {
  return (): Promise<T> => new Promise<T>((resolve, reject) => { run((error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}
export function promisify<A, T>(run: (a: A, done: (error: Error | null, value: T) => void) => void): (a: A) => Promise<T> {
  return (a: A): Promise<T> => new Promise<T>((resolve, reject) => { run(a, (error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}
export function promisify<A, B, T>(run: (a: A, b: B, done: (error: Error | null, value: T) => void) => void): (a: A, b: B) => Promise<T> {
  return (a: A, b: B): Promise<T> => new Promise<T>((resolve, reject) => { run(a, b, (error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}
