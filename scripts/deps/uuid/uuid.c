/* Implementacion minima de libuuid (UUID v4 aleatorios); ver uuid/uuid.h. */
#define _GNU_SOURCE
#include "uuid/uuid.h"
#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#if defined(__linux__)
#include <sys/random.h>
#endif

static void random_bytes(unsigned char *out, size_t n) {
  size_t done = 0;
#if defined(__linux__)
  while (done < n) {
    ssize_t got = getrandom(out + done, n - done, 0);
    if (got <= 0) break;
    done += (size_t)got;
  }
#endif
  if (done < n) {
    int fd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
    while (fd >= 0 && done < n) {
      ssize_t got = read(fd, out + done, n - done);
      if (got <= 0) break;
      done += (size_t)got;
    }
    if (fd >= 0) close(fd);
  }
  if (done < n) { /* sin fuente de entropia: no devolver ceros */
    unsigned long long x = (unsigned long long)(size_t)out ^ (unsigned long long)getpid() * 6364136223846793005ULL;
    for (; done < n; done++) { x = x * 6364136223846793005ULL + 1442695040888963407ULL; out[done] = (unsigned char)(x >> 56); }
  }
}

void uuid_generate_random(uuid_t out) {
  random_bytes(out, 16);
  out[6] = (unsigned char)((out[6] & 0x0f) | 0x40);
  out[8] = (unsigned char)((out[8] & 0x3f) | 0x80);
}
void uuid_generate(uuid_t out) { uuid_generate_random(out); }
void uuid_clear(uuid_t uu) { memset(uu, 0, 16); }
int uuid_is_null(const uuid_t uu) { for (int i = 0; i < 16; i++) if (uu[i]) return 0; return 1; }
int uuid_compare(const uuid_t a, const uuid_t b) { return memcmp(a, b, 16); }
void uuid_copy(uuid_t dst, const uuid_t src) { memcpy(dst, src, 16); }

static void unparse(const uuid_t uu, char *out, const char *digits) {
  int pos = 0;
  for (int i = 0; i < 16; i++) {
    if (i == 4 || i == 6 || i == 8 || i == 10) out[pos++] = '-';
    out[pos++] = digits[uu[i] >> 4];
    out[pos++] = digits[uu[i] & 15];
  }
  out[pos] = 0;
}
void uuid_unparse_lower(const uuid_t uu, char *out) { unparse(uu, out, "0123456789abcdef"); }
void uuid_unparse_upper(const uuid_t uu, char *out) { unparse(uu, out, "0123456789ABCDEF"); }
void uuid_unparse(const uuid_t uu, char *out) { uuid_unparse_lower(uu, out); }

static int hexval(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}
int uuid_parse(const char *in, uuid_t uu) {
  if (strlen(in) != 36) return -1;
  unsigned char tmp[16]; int n = 0;
  for (int i = 0; i < 36;) {
    if (i == 8 || i == 13 || i == 18 || i == 23) { if (in[i] != '-') return -1; i++; continue; }
    int hi = hexval(in[i]), lo = hexval(in[i + 1]);
    if (hi < 0 || lo < 0) return -1;
    tmp[n++] = (unsigned char)(hi * 16 + lo); i += 2;
  }
  memcpy(uu, tmp, 16);
  return 0;
}
