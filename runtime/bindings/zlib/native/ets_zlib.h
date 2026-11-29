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
#ifdef __cplusplus
}
#endif
