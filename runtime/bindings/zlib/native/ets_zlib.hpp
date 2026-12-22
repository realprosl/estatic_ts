// Puente C++ de la binding zlib: tipos de ETS (std::string, double) sobre ets_zlib.h.
#pragma once
#include <string>
#include <cstdio>
#include <cstdlib>
#include "runtime/ets_result.hpp"
#include "ets_zlib.h"

namespace estatic_zlib {
inline const unsigned char* bytes(const std::string& s) { return reinterpret_cast<const unsigned char*>(s.data()); }
inline double crc32(const std::string& data) { return static_cast<double>(ets_zlib_crc32(bytes(data), data.size())); }
inline double adler32(const std::string& data) { return static_cast<double>(ets_zlib_adler32(bytes(data), data.size())); }
inline std::string version() { return std::string(ets_zlib_version()); }
inline std::string deflate(const std::string& data, double level) {
    std::string out(ets_zlib_bound(data.size()), '\0');
    const int lv = level < 0 ? -1 : (level > 9 ? 9 : static_cast<int>(level));
    const size_t written = ets_zlib_deflate(bytes(data), data.size(), reinterpret_cast<unsigned char*>(out.data()), out.size(), lv);
    if (written == 0 && !data.empty()) { std::fprintf(stderr, "zlib: deflate falló\n"); std::exit(1); }
    out.resize(written); return out;
}
// expected: tamaño original (zlib no lo guarda en el flujo).
inline std::string inflate(const std::string& data, double expected) {
    std::string out(expected > 0 ? static_cast<size_t>(expected) : 0, '\0');
    if (out.empty()) return out;
    const size_t written = ets_zlib_inflate(bytes(data), data.size(), reinterpret_cast<unsigned char*>(out.data()), out.size());
    if (written == 0) { std::fprintf(stderr, "zlib: inflate falló (datos corruptos o tamaño incorrecto)\n"); std::exit(1); }
    out.resize(written); return out;
}
inline ets::Result<std::string> inflateAll(const std::string& data, double limit) {
    struct State { std::string out; size_t limit; } state{{}, limit > 0 ? static_cast<size_t>(limit) : 0};
    const int done = ets_zlib_inflate_all(bytes(data), data.size(), [](void* raw, const unsigned char* chunk, size_t size) -> int {
        State& s = *static_cast<State*>(raw); if (size > s.limit - s.out.size()) return 0;
        s.out.append(reinterpret_cast<const char*>(chunk), size); return 1;
    }, &state);
    if (done == 1) return ets::Result<std::string>::success(std::move(state.out));
    return ets::Result<std::string>::failure(done < 0 ? "zlib: el resultado pasa del límite" : "zlib: datos corruptos o incompletos");
}
}
