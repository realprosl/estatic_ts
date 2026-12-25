// Rutas y direcciones file:// para node/url.ts.
#pragma once
#include <string>
#include "runtime/lib/node/buffer.hpp"

namespace ets_node {

inline std::string percentDecode(std::string text) {
    std::string out;
    for (std::size_t at = 0; at < text.size(); ++at) {
        const int high = at + 2 < text.size() && text[at] == '%' ? hexDigit(text[at + 1]) : -1; const int low = high >= 0 ? hexDigit(text[at + 2]) : -1;
        if (low >= 0) { out += static_cast<char>(high << 4 | low); at += 2; } else out += text[at];
    }
    return out;
}
// Lo que pathToFileURL deja sin codificar es lo que URL admite en una ruta.
inline std::string percentEncodePath(std::string path) {
    std::string out; const std::string plain = "/-_.!~*'()$&+,;=:@[]|";
    for (const unsigned char c : path) { if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || plain.find(static_cast<char>(c)) != std::string::npos) out += static_cast<char>(c); else { out += '%'; out += "0123456789ABCDEF"[c >> 4]; out += "0123456789ABCDEF"[c & 15]; } }
    return out;
}

}  // namespace ets_node
