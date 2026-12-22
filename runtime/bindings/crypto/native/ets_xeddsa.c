/* Firmas con claves X25519, como las hace el protocolo Signal (XEdDSA con el bit de
   signo en el último byte de la firma). OpenSSL no deja firmar con un escalar dado,
   así que la aritmética de la curva va aquí: es la de TweetNaCl (dominio público,
   https://tweetnacl.cr.yp.to), en tiempo constante. Verificar sí se hace con OpenSSL. */
#include "ets_crypto.h"
#include <stdint.h>
#include <string.h>
#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/rand.h>

typedef int64_t gf[16];
static const gf gf0 = {0}, gf1 = {1};
static const gf D2 = {0xf159, 0x26b2, 0x9b94, 0xebd6, 0xb156, 0x8283, 0x149a, 0x00e0, 0xd130, 0xeef3, 0x80f2, 0x198e, 0xfce7, 0x56df, 0xd9dc, 0x2406};
static const gf X = {0xd51a, 0x8f25, 0x2d60, 0xc956, 0xa7b2, 0x9525, 0xc760, 0x692c, 0xdc5c, 0xfdd6, 0xe231, 0xc0a4, 0x53fe, 0xcd6e, 0x36d3, 0x2169};
static const gf Y = {0x6658, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666};

static void set(gf r, const gf a) { for (int i = 0; i < 16; i++) r[i] = a[i]; }
static void carry(gf o) {
  for (int i = 0; i < 16; i++) {
    o[i] += (1LL << 16); const int64_t c = o[i] >> 16;
    o[(i + 1) * (i < 15)] += c - 1 + 37 * (c - 1) * (i == 15);
    o[i] -= c * 65536;
  }
}
static void swap(gf p, gf q, int b) { const int64_t c = ~(int64_t)(b - 1); for (int i = 0; i < 16; i++) { const int64_t t = c & (p[i] ^ q[i]); p[i] ^= t; q[i] ^= t; } }
static void pack25519(ets_byte* o, const gf n) {
  gf m, t; set(t, n); carry(t); carry(t); carry(t);
  for (int j = 0; j < 2; j++) {
    m[0] = t[0] - 0xffed;
    for (int i = 1; i < 15; i++) { m[i] = t[i] - 0xffff - ((m[i - 1] >> 16) & 1); m[i - 1] &= 0xffff; }
    m[15] = t[15] - 0x7fff - ((m[14] >> 16) & 1); const int b = (int)((m[15] >> 16) & 1); m[14] &= 0xffff;
    swap(t, m, 1 - b);
  }
  for (int i = 0; i < 16; i++) { o[2 * i] = (ets_byte)(t[i] & 0xff); o[2 * i + 1] = (ets_byte)(t[i] >> 8); }
}
static int parity(const gf a) { ets_byte d[32]; pack25519(d, a); return d[0] & 1; }
static void unpack25519(gf o, const ets_byte* n) { for (int i = 0; i < 16; i++) o[i] = n[2 * i] + ((int64_t)n[2 * i + 1] << 8); o[15] &= 0x7fff; }
static void add(gf o, const gf a, const gf b) { for (int i = 0; i < 16; i++) o[i] = a[i] + b[i]; }
static void sub(gf o, const gf a, const gf b) { for (int i = 0; i < 16; i++) o[i] = a[i] - b[i]; }
static void mul(gf o, const gf a, const gf b) {
  int64_t t[31] = {0};
  for (int i = 0; i < 16; i++) for (int j = 0; j < 16; j++) t[i + j] += a[i] * b[j];
  for (int i = 0; i < 15; i++) t[i] += 38 * t[i + 16];
  for (int i = 0; i < 16; i++) o[i] = t[i];
  carry(o); carry(o);
}
static void invert(gf o, const gf i) { gf c; set(c, i); for (int a = 253; a >= 0; a--) { mul(c, c, c); if (a != 2 && a != 4) mul(c, c, i); } set(o, c); }

static void point_add(gf p[4], gf q[4]) {
  gf a, b, c, d, t, e, f, g, h;
  sub(a, p[1], p[0]); sub(t, q[1], q[0]); mul(a, a, t);
  add(b, p[0], p[1]); add(t, q[0], q[1]); mul(b, b, t);
  mul(c, p[3], q[3]); mul(c, c, D2); mul(d, p[2], q[2]); add(d, d, d);
  sub(e, b, a); sub(f, d, c); add(g, d, c); add(h, b, a);
  mul(p[0], e, f); mul(p[1], h, g); mul(p[2], g, f); mul(p[3], e, h);
}
static void base_multiply(ets_byte out[32], const ets_byte scalar[32]) {
  gf p[4], q[4], inverse, x, y;
  set(p[0], gf0); set(p[1], gf1); set(p[2], gf1); set(p[3], gf0);
  set(q[0], X); set(q[1], Y); set(q[2], gf1); mul(q[3], X, Y);
  for (int i = 255; i >= 0; i--) {
    const int b = (scalar[i / 8] >> (i & 7)) & 1;
    for (int k = 0; k < 4; k++) swap(p[k], q[k], b);
    point_add(q, p); point_add(p, p);
    for (int k = 0; k < 4; k++) swap(p[k], q[k], b);
  }
  invert(inverse, p[2]); mul(x, p[0], inverse); mul(y, p[1], inverse);
  pack25519(out, y); out[31] ^= (ets_byte)(parity(x) << 7);
  OPENSSL_cleanse(p, sizeof p); OPENSSL_cleanse(q, sizeof q);
}

static const int64_t L[32] = {0xed, 0xd3, 0xf5, 0x5c, 0x1a, 0x63, 0x12, 0x58, 0xd6, 0x9c, 0xf7, 0xa2, 0xde, 0xf9, 0xde, 0x14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x10};
static void mod_l(ets_byte* r, int64_t x[64]) {
  int64_t c; int j;
  for (int i = 63; i >= 32; --i) {
    c = 0;
    for (j = i - 32; j < i - 12; ++j) { x[j] += c - 16 * x[i] * L[j - (i - 32)]; c = (x[j] + 128) >> 8; x[j] -= c * 256; }
    x[j] += c; x[i] = 0;
  }
  c = 0;
  for (j = 0; j < 32; j++) { x[j] += c - (x[31] >> 4) * L[j]; c = x[j] >> 8; x[j] &= 255; }
  for (j = 0; j < 32; j++) x[j] -= c * L[j];
  for (int i = 0; i < 32; i++) { x[i + 1] += x[i] >> 8; r[i] = (ets_byte)(x[i] & 255); }
}
static void reduce(ets_byte* r) { int64_t x[64]; for (int i = 0; i < 64; i++) x[i] = r[i]; memset(r, 0, 64); mod_l(r, x); OPENSSL_cleanse(x, sizeof x); }

static int sha512(const ets_byte* a, size_t na, const ets_byte* b, size_t nb, const ets_byte* c, size_t nc, const ets_byte* d, size_t nd, ets_byte out[64]) {
  EVP_MD_CTX* ctx = EVP_MD_CTX_new(); unsigned int n = 0;
  const int good = ctx && EVP_DigestInit_ex(ctx, EVP_sha512(), NULL) == 1 && EVP_DigestUpdate(ctx, a, na) == 1 && EVP_DigestUpdate(ctx, b, nb) == 1 &&
                   EVP_DigestUpdate(ctx, c, nc) == 1 && EVP_DigestUpdate(ctx, d, nd) == 1 && EVP_DigestFinal_ex(ctx, out, &n) == 1;
  EVP_MD_CTX_free(ctx); return good;
}

int ets_crypto_xeddsa_sign(const ets_byte* private_key, const ets_byte* data, size_t size, ets_byte* out) {
  ets_byte k[32], A[32], prefix[32], noise[64], r[64], h[64]; int64_t x[64] = {0};
  memcpy(k, private_key, 32); k[0] &= 248; k[31] &= 127; k[31] |= 64;
  memset(prefix, 0xff, 32); prefix[0] = 0xfe;
  if (RAND_bytes(noise, 64) != 1) return -1;
  base_multiply(A, k); const ets_byte sign = A[31] & 0x80;
  int good = sha512(prefix, 32, k, 32, data, size, noise, 64, r);
  if (good) {
    reduce(r); base_multiply(out, r);
    good = sha512(out, 32, A, 32, data, size, NULL, 0, h);
  }
  if (good) {
    reduce(h);
    for (int i = 0; i < 32; i++) x[i] = r[i];
    for (int i = 0; i < 32; i++) for (int j = 0; j < 32; j++) x[i + j] += (int64_t)h[i] * k[j];
    mod_l(out + 32, x); out[63] = (ets_byte)((out[63] & 0x7f) | sign);
  }
  OPENSSL_cleanse(k, sizeof k); OPENSSL_cleanse(r, sizeof r); OPENSSL_cleanse(x, sizeof x);
  return good ? 64 : -1;
}
int ets_crypto_xeddsa_verify(const ets_byte* public_key, const ets_byte* data, size_t size, const ets_byte* signature) {
  /* De Montgomery a Edwards: y = (u - 1) / (u + 1). */
  gf u, a, b; ets_byte ed[32], plain[64];
  unpack25519(u, public_key); sub(a, u, gf1); add(b, u, gf1); invert(b, b); mul(a, a, b); pack25519(ed, a);
  ed[31] = (ets_byte)((ed[31] & 0x7f) | (signature[63] & 0x80));
  memcpy(plain, signature, 64); plain[63] &= 0x7f;
  return ets_crypto_ed25519_verify(ed, data, size, plain);
}
