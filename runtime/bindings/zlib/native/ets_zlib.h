// Frontera C de la binding zlib (#215 tanda 4): se compila a libzlib.a.
#pragma once
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
unsigned long ets_zlib_crc32(const unsigned char* data, size_t length);
unsigned long ets_zlib_adler32(const unsigned char* data, size_t length);
const char* ets_zlib_version(void);
// Devuelve el tamaño escrito en out, o 0 si no cabe o falla.
size_t ets_zlib_deflate(const unsigned char* data, size_t length, unsigned char* out, size_t capacity, int level);
size_t ets_zlib_inflate(const unsigned char* data, size_t length, unsigned char* out, size_t capacity);
size_t ets_zlib_bound(size_t length);
// Descomprime sin saber el tamaño, llamando a sink con cada trozo; sink devuelve 0 para
// parar. Devuelve 1 si el flujo está completo, 0 si está dañado y -1 si paró sink.
int ets_zlib_inflate_all(const unsigned char* data, size_t length, int (*sink)(void* state, const unsigned char* chunk, size_t size), void* state);
#ifdef __cplusplus
}
#endif
