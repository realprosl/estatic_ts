// Binding de zlib en la distribución (#215 tanda 4): import { crc32 } from "estatic:zlib".
// El código C de native/ se compila una vez a libzlib.a (install.sh lo deja hecho)
// y se enlaza con la zlib de la instalación solo si el programa importa este módulo.
@include("runtime/bindings/zlib/native/ets_zlib.hpp")

// CRC-32 (el de gzip/PNG) de los bytes del texto.
@cpp_native("estatic_zlib::crc32")
export function crc32(data: string): number;
// Adler-32 de los bytes del texto.
@cpp_native("estatic_zlib::adler32")
export function adler32(data: string): number;
// Versión de la zlib enlazada.
@cpp_native("estatic_zlib::version")
export function version(): string;
// Comprime en formato zlib (nivel 0–9, -1 = por defecto).
@cpp_native("estatic_zlib::deflate")
export function deflate(data: string, level: number): string;
// Descomprime; size es el tamaño original (zlib no lo guarda en el flujo).
@cpp_native("estatic_zlib::inflate")
export function inflate(data: string, size: number): string;
// Descomprime sin saber el tamaño: error si los datos están mal o pasan de limit bytes.
@cpp_native("estatic_zlib::inflateAll")
function nativeInflateAll(data: string, limit: number): Result<string, string>;
export function inflateAll(data: string, limit: number = 67108864): Result<string, string> { return nativeInflateAll(data, limit); }
