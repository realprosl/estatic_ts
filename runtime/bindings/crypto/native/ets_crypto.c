#include "ets_crypto.h"
#include <limits.h>
#include <string.h>
#include <openssl/crypto.h>
#include <openssl/err.h>
#include <openssl/evp.h>
#include <openssl/hmac.h>
#include <openssl/rand.h>

/* Un fallo esperado (datos manipulados) no debe dejar errores en la cola del hilo:
   SSL_get_error los tomaría por suyos. */
static int done(int result) { if (result <= 0) ERR_clear_error(); return result; }

static const EVP_MD* digest(const char* name) {
  if (strcmp(name, "sha256") == 0) return EVP_sha256();
  if (strcmp(name, "sha512") == 0) return EVP_sha512();
  if (strcmp(name, "sha384") == 0) return EVP_sha384();
  if (strcmp(name, "sha1") == 0) return EVP_sha1();
  if (strcmp(name, "md5") == 0) return EVP_md5();
  return NULL;
}

int ets_crypto_random(ets_byte* out, size_t size) {
  if (size > INT_MAX) return -1;
  return RAND_bytes(out, (int)size) == 1 ? (int)size : -1;
}
int ets_crypto_hash(const char* algorithm, const ets_byte* data, size_t size, ets_byte* out) {
  const EVP_MD* md = digest(algorithm); unsigned int written = 0;
  if (!md || EVP_Digest(data, size, out, &written, md, NULL) != 1) return -1;
  return (int)written;
}
int ets_crypto_hmac(const char* algorithm, const ets_byte* key, size_t key_size, const ets_byte* data, size_t size, ets_byte* out) {
  const EVP_MD* md = digest(algorithm); unsigned int written = 0;
  if (!md || key_size > INT_MAX || !HMAC(md, key, (int)key_size, data, size, out, &written)) return -1;
  return (int)written;
}
int ets_crypto_pbkdf2(const char* algorithm, const ets_byte* password, size_t password_size, const ets_byte* salt, size_t salt_size, int iterations, ets_byte* out, size_t length) {
  const EVP_MD* md = digest(algorithm);
  if (!md || iterations < 1 || length > INT_MAX || password_size > INT_MAX || salt_size > INT_MAX) return -1;
  return PKCS5_PBKDF2_HMAC((const char*)password, (int)password_size, salt, (int)salt_size, iterations, md, (int)length, out) == 1 ? (int)length : -1;
}
int ets_crypto_equal(const ets_byte* a, const ets_byte* b, size_t size) { return CRYPTO_memcmp(a, b, size) == 0; }

/* mode: 'g' GCM, 'c' CBC, 't' CTR */
static const EVP_CIPHER* aes(char mode, size_t key_size) {
  if (key_size == 32) return mode == 'g' ? EVP_aes_256_gcm() : mode == 'c' ? EVP_aes_256_cbc() : EVP_aes_256_ctr();
  if (key_size == 16) return mode == 'g' ? EVP_aes_128_gcm() : mode == 'c' ? EVP_aes_128_cbc() : EVP_aes_128_ctr();
  return NULL;
}

int ets_crypto_gcm_encrypt(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* aad, size_t aad_size, const ets_byte* data, size_t size, ets_byte* out) {
  const EVP_CIPHER* cipher = aes('g', key_size); int n = 0, last = 0, result = -1;
  if (!cipher || iv_size == 0 || iv_size > 64 || size > INT_MAX - 16 || aad_size > INT_MAX) return -1;
  EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new(); if (!ctx) return -1;
  if (EVP_EncryptInit_ex(ctx, cipher, NULL, NULL, NULL) == 1 && EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_IVLEN, (int)iv_size, NULL) == 1 &&
      EVP_EncryptInit_ex(ctx, NULL, NULL, key, iv) == 1 && (aad_size == 0 || EVP_EncryptUpdate(ctx, NULL, &n, aad, (int)aad_size) == 1)) {
    n = 0;
    if ((size == 0 || EVP_EncryptUpdate(ctx, out, &n, data, (int)size) == 1) && EVP_EncryptFinal_ex(ctx, out + n, &last) == 1 &&
        EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_GET_TAG, 16, out + n + last) == 1) result = n + last + 16;
  }
  EVP_CIPHER_CTX_free(ctx); return done(result);
}
int ets_crypto_gcm_decrypt(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* aad, size_t aad_size, const ets_byte* data, size_t size, ets_byte* out) {
  const EVP_CIPHER* cipher = aes('g', key_size); int n = 0, last = 0, result = -1;
  if (!cipher || iv_size == 0 || iv_size > 64 || size < 16 || size > INT_MAX || aad_size > INT_MAX) return -1;
  EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new(); if (!ctx) return -1;
  const size_t body = size - 16;
  if (EVP_DecryptInit_ex(ctx, cipher, NULL, NULL, NULL) == 1 && EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_IVLEN, (int)iv_size, NULL) == 1 &&
      EVP_DecryptInit_ex(ctx, NULL, NULL, key, iv) == 1 && (aad_size == 0 || EVP_DecryptUpdate(ctx, NULL, &n, aad, (int)aad_size) == 1)) {
    n = 0;
    if ((body == 0 || EVP_DecryptUpdate(ctx, out, &n, data, (int)body) == 1) && EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_TAG, 16, (void*)(data + body)) == 1 &&
        EVP_DecryptFinal_ex(ctx, out + n, &last) == 1) result = n + last;
  }
  if (result < 0 && body > 0) OPENSSL_cleanse(out, body); /* sin autenticar no se entrega nada */
  EVP_CIPHER_CTX_free(ctx); return done(result);
}
static int crypt(const EVP_CIPHER* cipher, int encrypt, const ets_byte* key, const ets_byte* iv, size_t iv_size, const ets_byte* data, size_t size, ets_byte* out) {
  int n = 0, last = 0, result = -1;
  if (!cipher || iv_size != 16 || size > INT_MAX - 16) return -1;
  EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new(); if (!ctx) return -1;
  if (EVP_CipherInit_ex(ctx, cipher, NULL, key, iv, encrypt) == 1 && (size == 0 || EVP_CipherUpdate(ctx, out, &n, data, (int)size) == 1) &&
      EVP_CipherFinal_ex(ctx, out + n, &last) == 1) result = n + last;
  EVP_CIPHER_CTX_free(ctx); return done(result);
}
int ets_crypto_cbc(int encrypt, const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* data, size_t size, ets_byte* out) {
  return crypt(aes('c', key_size), encrypt, key, iv, iv_size, data, size, out);
}
int ets_crypto_ctr(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* data, size_t size, ets_byte* out) {
  return crypt(aes('t', key_size), 1, key, iv, iv_size, data, size, out);
}

static int raw_public(int type, const ets_byte* private_key, ets_byte* out) {
  size_t size = 32; EVP_PKEY* key = EVP_PKEY_new_raw_private_key(type, NULL, private_key, 32);
  const int good = key && EVP_PKEY_get_raw_public_key(key, out, &size) == 1 && size == 32;
  EVP_PKEY_free(key); return done(good ? 32 : -1);
}
int ets_crypto_x25519_public(const ets_byte* private_key, ets_byte* out) { return raw_public(EVP_PKEY_X25519, private_key, out); }
int ets_crypto_ed25519_public(const ets_byte* seed, ets_byte* out) { return raw_public(EVP_PKEY_ED25519, seed, out); }
int ets_crypto_x25519(const ets_byte* private_key, const ets_byte* public_key, ets_byte* out) {
  size_t size = 32; int good = 0;
  EVP_PKEY* mine = EVP_PKEY_new_raw_private_key(EVP_PKEY_X25519, NULL, private_key, 32);
  EVP_PKEY* theirs = EVP_PKEY_new_raw_public_key(EVP_PKEY_X25519, NULL, public_key, 32);
  EVP_PKEY_CTX* ctx = mine ? EVP_PKEY_CTX_new(mine, NULL) : NULL;
  /* EVP_PKEY_derive rechaza el resultado cero (claves públicas de orden bajo). */
  if (ctx && theirs && EVP_PKEY_derive_init(ctx) == 1 && EVP_PKEY_derive_set_peer(ctx, theirs) == 1) good = EVP_PKEY_derive(ctx, out, &size) == 1 && size == 32;
  EVP_PKEY_CTX_free(ctx); EVP_PKEY_free(theirs); EVP_PKEY_free(mine); return done(good ? 32 : -1);
}
int ets_crypto_ed25519_sign(const ets_byte* seed, const ets_byte* data, size_t size, ets_byte* out) {
  size_t written = 64; int good = 0;
  EVP_PKEY* key = EVP_PKEY_new_raw_private_key(EVP_PKEY_ED25519, NULL, seed, 32); EVP_MD_CTX* ctx = EVP_MD_CTX_new();
  if (key && ctx && EVP_DigestSignInit(ctx, NULL, NULL, NULL, key) == 1) good = EVP_DigestSign(ctx, out, &written, data, size) == 1 && written == 64;
  EVP_MD_CTX_free(ctx); EVP_PKEY_free(key); return done(good ? 64 : -1);
}
int ets_crypto_ed25519_verify(const ets_byte* public_key, const ets_byte* data, size_t size, const ets_byte* signature) {
  int good = 0; EVP_PKEY* key = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, public_key, 32); EVP_MD_CTX* ctx = EVP_MD_CTX_new();
  if (key && ctx && EVP_DigestVerifyInit(ctx, NULL, NULL, NULL, key) == 1) good = EVP_DigestVerify(ctx, signature, 64, data, size) == 1;
  EVP_MD_CTX_free(ctx); EVP_PKEY_free(key); return done(good);
}
