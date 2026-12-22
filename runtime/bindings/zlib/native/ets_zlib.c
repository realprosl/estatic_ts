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
int ets_zlib_inflate_all(const unsigned char* data, size_t length, int (*sink)(void* state, const unsigned char* chunk, size_t size), void* state) {
  unsigned char chunk[16384]; z_stream stream = {0}; int status = Z_OK, result = 0;
  if (length > (uInt)-1 || inflateInit(&stream) != Z_OK) return 0;
  stream.next_in = (Bytef*)data; stream.avail_in = (uInt)length;
  while (status == Z_OK) {
    stream.next_out = chunk; stream.avail_out = sizeof chunk;
    status = inflate(&stream, Z_NO_FLUSH);
    if (status != Z_OK && status != Z_STREAM_END) break;
    if (!sink(state, chunk, sizeof chunk - stream.avail_out)) { result = -1; break; }
    if (status == Z_STREAM_END) result = 1;
  }
  inflateEnd(&stream); return result;
}
