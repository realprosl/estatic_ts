#include <zlib.h>
#include "ets_zlib.h"

unsigned long ets_zlib_crc32(const unsigned char* data, size_t length) { return crc32(crc32(0L, Z_NULL, 0), data, (uInt)length); }
unsigned long ets_zlib_adler32(const unsigned char* data, size_t length) { return adler32(adler32(0L, Z_NULL, 0), data, (uInt)length); }
const char* ets_zlib_version(void) { return zlibVersion(); }
size_t ets_zlib_bound(size_t length) { return (size_t)compressBound((uLong)length); }
size_t ets_zlib_deflate(const unsigned char* data, size_t length, unsigned char* out, size_t capacity, int level) {
  uLongf written = (uLongf)capacity;
  if (compress2(out, &written, data, (uLong)length, level) != Z_OK) return 0;
  return (size_t)written;
}
size_t ets_zlib_inflate(const unsigned char* data, size_t length, unsigned char* out, size_t capacity) {
  uLongf written = (uLongf)capacity;
  if (uncompress(out, &written, data, (uLong)length) != Z_OK) return 0;
  return (size_t)written;
}
