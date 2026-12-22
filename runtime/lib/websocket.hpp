// Soporte en C++ de estatic:websocket: la máscara de las tramas (RFC 6455), byte a byte.
#pragma once
#include <string>
#include "runtime/ets_async.hpp"

namespace ets_websocket_lib {
// Un token que no cancela nada: los plazos bastan.
inline ets::CancellationToken noToken() { return ets::CancellationToken{}; }
inline std::string mask(std::string data, const std::string& key) {
    if (key.size() == 4) for (std::size_t i = 0; i < data.size(); ++i) data[i] = static_cast<char>(data[i] ^ key[i & 3]);
    return data;
}
// UTF-8 válido, como exige el protocolo en los mensajes de texto.
inline bool isUtf8(const std::string& s) {
    const std::size_t n = s.size();
    for (std::size_t i = 0; i < n;) {
        const auto at = [&](std::size_t k) { return k < n ? static_cast<unsigned char>(s[k]) : 0u; };
        const unsigned a = at(i), b = at(i + 1);
        const auto tail = [&](std::size_t k) { return (at(k) & 0xC0u) == 0x80u; };
        if (a < 0x80) i += 1;
        else if (a >= 0xC2 && a < 0xE0 && tail(i + 1)) i += 2;
        else if (a >= 0xE0 && a < 0xF0 && tail(i + 1) && tail(i + 2) && !(a == 0xE0 && b < 0xA0) && !(a == 0xED && b >= 0xA0)) i += 3;
        else if (a >= 0xF0 && a < 0xF5 && tail(i + 1) && tail(i + 2) && tail(i + 3) && !(a == 0xF0 && b < 0x90) && !(a == 0xF4 && b >= 0x90)) i += 4;
        else return false;
    }
    return true;
}
}  // namespace ets_websocket_lib
