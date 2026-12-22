/* Frontera C de estatic:crypto. Todas las funciones devuelven los bytes escritos
   en out, o -1 si fallan (clave de tamaño incorrecto, datos manipulados...). */
#pragma once
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef unsigned char ets_byte;
int ets_crypto_random(ets_byte* out, size_t size);
/* algorithm: md5, sha1, sha256, sha384, sha512. */
int ets_crypto_hash(const char* algorithm, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_hmac(const char* algorithm, const ets_byte* key, size_t key_size, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_pbkdf2(const char* algorithm, const ets_byte* password, size_t password_size, const ets_byte* salt, size_t salt_size, int iterations, ets_byte* out, size_t length);
int ets_crypto_equal(const ets_byte* a, const ets_byte* b, size_t size);
/* AES-GCM: out = cifrado + etiqueta de 16 bytes. */
int ets_crypto_gcm_encrypt(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* aad, size_t aad_size, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_gcm_decrypt(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* aad, size_t aad_size, const ets_byte* data, size_t size, ets_byte* out);
/* AES-CBC con relleno PKCS#7: out necesita size + 16. */
int ets_crypto_cbc(int encrypt, const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_ctr(const ets_byte* key, size_t key_size, const ets_byte* iv, size_t iv_size, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_x25519_public(const ets_byte* private_key, ets_byte* out);
int ets_crypto_x25519(const ets_byte* private_key, const ets_byte* public_key, ets_byte* out);
int ets_crypto_ed25519_public(const ets_byte* seed, ets_byte* out);
int ets_crypto_ed25519_sign(const ets_byte* seed, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_ed25519_verify(const ets_byte* public_key, const ets_byte* data, size_t size, const ets_byte* signature);
/* Firmas con claves X25519 (las del protocolo Signal). */
int ets_crypto_xeddsa_sign(const ets_byte* private_key, const ets_byte* data, size_t size, ets_byte* out);
int ets_crypto_xeddsa_verify(const ets_byte* public_key, const ets_byte* data, size_t size, const ets_byte* signature);
#ifdef __cplusplus
}
#endif
