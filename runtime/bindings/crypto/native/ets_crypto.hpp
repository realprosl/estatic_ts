// Puente C++ de estatic:crypto: tipos de ETS (std::string como bytes) sobre ets_crypto.h.
#pragma once
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>
#include "runtime/ets_result.hpp"
#include "ets_crypto.h"

namespace estatic_crypto {
using Bytes = ets::Result<std::string>;
inline const ets_byte* in(const std::string& s) { return reinterpret_cast<const ets_byte*>(s.data()); }
inline ets_byte* out(std::string& s) { return reinterpret_cast<ets_byte*>(s.data()); }
// Un error aquí es de programación (algoritmo que no existe) o de OpenSSL: no hay resultado que dar.
[[noreturn]] inline void fail(const char* what) { std::fprintf(stderr, "crypto: %s falló\n", what); std::exit(1); }
inline std::string must(std::string value, int written, const char* what) { if (written < 0) fail(what); value.resize(static_cast<size_t>(written)); return value; }
inline Bytes result(std::string value, int written, const char* message) {
    if (written < 0) return Bytes::failure(message);
    value.resize(static_cast<size_t>(written)); return Bytes::success(std::move(value));
}

inline std::string randomBytes(double size) { std::string r(size > 0 ? static_cast<size_t>(size) : 0, '\0'); const int n = ets_crypto_random(out(r), r.size()); return must(std::move(r), n, "randomBytes"); }
inline std::string hash(const std::string& algorithm, const std::string& data) { std::string r(64, '\0'); const int n = ets_crypto_hash(algorithm.c_str(), in(data), data.size(), out(r)); return must(std::move(r), n, "hash"); }
inline std::string hmac(const std::string& algorithm, const std::string& key, const std::string& data) { std::string r(64, '\0'); const int n = ets_crypto_hmac(algorithm.c_str(), in(key), key.size(), in(data), data.size(), out(r)); return must(std::move(r), n, "hmac"); }
inline std::string pbkdf2(const std::string& algorithm, const std::string& password, const std::string& salt, double iterations, double length) {
    std::string r(length > 0 ? static_cast<size_t>(length) : 0, '\0');
    const int n = ets_crypto_pbkdf2(algorithm.c_str(), in(password), password.size(), in(salt), salt.size(), static_cast<int>(iterations), out(r), r.size());
    return must(std::move(r), n, "pbkdf2");
}
inline bool equal(const std::string& a, const std::string& b) { return a.size() == b.size() && ets_crypto_equal(in(a), in(b), a.size()) != 0; }

inline Bytes gcmEncrypt(const std::string& key, const std::string& iv, const std::string& data, const std::string& aad) {
    std::string r(data.size() + 16, '\0'); const int n = ets_crypto_gcm_encrypt(in(key), key.size(), in(iv), iv.size(), in(aad), aad.size(), in(data), data.size(), out(r));
    return result(std::move(r), n, "AES-GCM: clave o iv de tamaño incorrecto");
}
inline Bytes gcmDecrypt(const std::string& key, const std::string& iv, const std::string& data, const std::string& aad) {
    std::string r(data.size() + 16, '\0'); const int n = ets_crypto_gcm_decrypt(in(key), key.size(), in(iv), iv.size(), in(aad), aad.size(), in(data), data.size(), out(r));
    return result(std::move(r), n, "AES-GCM: datos manipulados o clave incorrecta");
}
inline Bytes cbc(bool encrypt, const std::string& key, const std::string& iv, const std::string& data) {
    std::string r(data.size() + 32, '\0'); const int n = ets_crypto_cbc(encrypt ? 1 : 0, in(key), key.size(), in(iv), iv.size(), in(data), data.size(), out(r));
    return result(std::move(r), n, encrypt ? "AES-CBC: clave o iv de tamaño incorrecto" : "AES-CBC: datos corruptos o clave incorrecta");
}
inline Bytes ctr(const std::string& key, const std::string& iv, const std::string& data) {
    std::string r(data.size() + 16, '\0'); const int n = ets_crypto_ctr(in(key), key.size(), in(iv), iv.size(), in(data), data.size(), out(r));
    return result(std::move(r), n, "AES-CTR: clave o iv de tamaño incorrecto");
}

inline std::string toHex(const std::string& data) {
    static const char digits[] = "0123456789abcdef"; std::string r; r.reserve(data.size() * 2);
    for (const char c : data) { const auto b = static_cast<unsigned char>(c); r.push_back(digits[b >> 4]); r.push_back(digits[b & 15]); }
    return r;
}
inline Bytes fromHex(const std::string& text) {
    const auto digit = [](char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; };
    if (text.size() % 2 != 0) return Bytes::failure("hex: número impar de dígitos");
    std::string r; r.reserve(text.size() / 2);
    for (size_t i = 0; i < text.size(); i += 2) {
        const int a = digit(text[i]), b = digit(text[i + 1]); if (a < 0 || b < 0) return Bytes::failure("hex: dígito no válido");
        r.push_back(static_cast<char>(a * 16 + b));
    }
    return Bytes::success(std::move(r));
}
inline std::string toBase64(const std::string& data) {
    static const char table[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; std::string r; r.reserve((data.size() + 2) / 3 * 4);
    const ets_byte* d = in(data); const size_t n = data.size();
    for (size_t i = 0; i < n; i += 3) {
        const unsigned v = (unsigned(d[i]) << 16) | (i + 1 < n ? unsigned(d[i + 1]) << 8 : 0u) | (i + 2 < n ? unsigned(d[i + 2]) : 0u);
        r.push_back(table[v >> 18]); r.push_back(table[(v >> 12) & 63]);
        r.push_back(i + 1 < n ? table[(v >> 6) & 63] : '='); r.push_back(i + 2 < n ? table[v & 63] : '=');
    }
    return r;
}
// Admite también el alfabeto de URL y que falte el relleno.
inline Bytes fromBase64(const std::string& text) {
    size_t size = text.size(); while (size > 0 && text[size - 1] == '=') --size;
    if (size % 4 == 1 || text.size() - size > 2) return Bytes::failure("base64: longitud no válida");
    std::string r; r.reserve(size * 3 / 4); unsigned v = 0; int bits = 0;
    for (size_t i = 0; i < size; ++i) {
        const char c = text[i];
        const int d = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52 : c == '+' || c == '-' ? 62 : c == '/' || c == '_' ? 63 : -1;
        if (d < 0) return Bytes::failure("base64: carácter no válido");
        v = (v << 6) | unsigned(d); bits += 6; if (bits >= 8) { bits -= 8; r.push_back(static_cast<char>((v >> bits) & 255)); }
    }
    return Bytes::success(std::move(r));
}
inline std::string fromBytes(const std::vector<double>& values) { std::string r; r.reserve(values.size()); for (const double v : values) r.push_back(static_cast<char>(static_cast<unsigned char>(static_cast<long long>(v)))); return r; }

inline Bytes x25519Public(const std::string& key) { std::string r(32, '\0'); const int n = key.size() == 32 ? ets_crypto_x25519_public(in(key), out(r)) : -1; return result(std::move(r), n, "X25519: la clave privada son 32 bytes"); }
inline Bytes x25519(const std::string& key, const std::string& peer) { std::string r(32, '\0'); const int n = key.size() == 32 && peer.size() == 32 ? ets_crypto_x25519(in(key), in(peer), out(r)) : -1; return result(std::move(r), n, "X25519: clave no válida"); }
inline Bytes ed25519Public(const std::string& seed) { std::string r(32, '\0'); const int n = seed.size() == 32 ? ets_crypto_ed25519_public(in(seed), out(r)) : -1; return result(std::move(r), n, "Ed25519: la clave privada son 32 bytes"); }
inline Bytes ed25519Sign(const std::string& seed, const std::string& data) { std::string r(64, '\0'); const int n = seed.size() == 32 ? ets_crypto_ed25519_sign(in(seed), in(data), data.size(), out(r)) : -1; return result(std::move(r), n, "Ed25519: la clave privada son 32 bytes"); }
inline bool ed25519Verify(const std::string& key, const std::string& data, const std::string& signature) { return key.size() == 32 && signature.size() == 64 && ets_crypto_ed25519_verify(in(key), in(data), data.size(), in(signature)) != 0; }
inline Bytes xeddsaSign(const std::string& key, const std::string& data) { std::string r(64, '\0'); const int n = key.size() == 32 ? ets_crypto_xeddsa_sign(in(key), in(data), data.size(), out(r)) : -1; return result(std::move(r), n, "XEdDSA: la clave privada son 32 bytes"); }
inline bool xeddsaVerify(const std::string& key, const std::string& data, const std::string& signature) { return key.size() == 32 && signature.size() == 64 && ets_crypto_xeddsa_verify(in(key), in(data), data.size(), in(signature)) != 0; }
}
