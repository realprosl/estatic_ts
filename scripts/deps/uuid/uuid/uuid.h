/* libuuid minima para el runtime de Estatic (#485).
 *
 * Drogon solo necesita generar UUID aleatorios (uuid_generate). Para no pedir al
 * usuario libuuid/uuid-dev ni arrastrar util-linux (que exige autotools), install.sh
 * compila esta implementacion pequena (scripts/deps/uuid/uuid.c) como libuuid.a. La
 * API es un subconjunto compatible con <uuid/uuid.h> de util-linux. */
#ifndef ETS_UUID_UUID_H
#define ETS_UUID_UUID_H
#ifdef __cplusplus
extern "C" {
#endif
typedef unsigned char uuid_t[16];
void uuid_generate(uuid_t out);
void uuid_generate_random(uuid_t out);
void uuid_clear(uuid_t uu);
int uuid_is_null(const uuid_t uu);
int uuid_compare(const uuid_t a, const uuid_t b);
void uuid_copy(uuid_t dst, const uuid_t src);
void uuid_unparse(const uuid_t uu, char *out);       /* 36 caracteres + NUL */
void uuid_unparse_lower(const uuid_t uu, char *out);
void uuid_unparse_upper(const uuid_t uu, char *out);
int uuid_parse(const char *in, uuid_t uu);           /* 0 si es valido */
#ifdef __cplusplus
}
#endif
#endif
