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

// Abre una librería creada con `etsc build --shared` y devuelve su handle.
export function openLibrary(path: string): Result<number, string> { return nativeOpen(path); }
// Descarga la librería. Después de esto el handle deja de valer.
export function closeLibrary(handle: number): boolean { return nativeClose(handle); }
// Una línea "nombre(tipos):resultado" por función exportada ("" si el handle no es válido).
export function libraryExports(handle: number): string { return nativeExports(handle); }
// Llama a una función exportada. number se pasa en decimal y boolean como "true" o "false".
export function callLibrary(handle: number, name: string, args: string[]): Result<string, string> { return nativeCall(handle, name, args); }
