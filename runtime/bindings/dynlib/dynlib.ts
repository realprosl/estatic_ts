// Librerías dinámicas de Estatic: cargarlas en tiempo de ejecución y llamar a sus funciones.
//
//   import { openLibrary, callLibrary, libraryExports, closeLibrary } from "estatic:dynlib";
//   const lib = openLibrary("./libsaludo.so");                 // Result<number, string>
//   if (lib.isOk()) {
//     libraryExports(lib.value());                              // "saludar(string):string"
//     const r = callLibrary(lib.value(), "saludar", ["Ana"]);   // Result<string, string>
//   }
//
// La librería se crea con el propio compilador, marcando las funciones con @dlexport:
//
//   @dlexport("saludar") function saludar(nombre: string): Result<string> { return ok("hola " + nombre); }
//   etsc build saludo.ts --shared --binary libsaludo.so
//
// Los argumentos y el resultado viajan como texto (ABI "ets-dl-1", ver docs/dynamic-libraries.md).
// Sin excepciones: un fallo, o un Result con error de la función, llega como Result con error.
// Solo Linux y macOS.

@include("runtime/bindings/dynlib/native/ets_dynlib.hpp")
@cpp_native("estatic_dynlib::open") function nativeOpen(path: string): Result<number, string>;
@cpp_native("estatic_dynlib::close") function nativeClose(handle: number): boolean;
@cpp_native("estatic_dynlib::exports") function nativeExports(handle: number): string;
@cpp_native("estatic_dynlib::call") function nativeCall(handle: number, name: string, args: string[]): Result<string, string>;

import { toString } from "estatic:number";

// Abre una librería creada con `etsc build --shared` y devuelve su handle.
export function openLibrary(path: string): Result<number, string> { return nativeOpen(path); }
// Descarga la librería. Después de esto el handle deja de valer.
export function closeLibrary(handle: number): boolean { return nativeClose(handle); }
// Una línea "nombre(tipos):resultado" por función exportada ("" si el handle no es válido).
export function libraryExports(handle: number): string { return nativeExports(handle); }
// Llama a una función exportada. number se pasa en decimal y boolean como "true" o "false".
export function callLibrary(handle: number, name: string, args: string[]): Result<string, string> { return nativeCall(handle, name, args); }

// Listas (T[] en una función @dlexport): cada elemento va como "<bytes>:<texto>" ("2:ab3:cde"), la lista
// vacía es "". encodeList arma el argumento y decodeList lee el resultado.
export function encodeList(items: string[]): string {
  let out: string = "";
  for (let i: number = 0; i < items.length; i = i + 1) {
    out = out + toString(items[i].length) + ":" + items[i];
  }
  return out;
}
export function decodeList(text: string): Result<string[], string> {
  let items: string[] = [];
  let pos: number = 0;
  while (pos < text.length) {
    let size: number = 0;
    let digits: number = 0;
    while (pos < text.length && text.charCodeAt(pos) >= 48 && text.charCodeAt(pos) <= 57) {
      size = size * 10 + (text.charCodeAt(pos) - 48);
      pos = pos + 1;
      digits = digits + 1;
    }
    if (digits == 0 || pos >= text.length || text.charCodeAt(pos) != 58 || pos + 1 + size > text.length) {
      return err<string[]>("lista mal formada en la posición " + toString(pos));
    }
    items.push(text.substring(pos + 1, pos + 1 + size));
    pos = pos + 1 + size;
  }
  return ok(items);
}
