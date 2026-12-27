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

// application/x-www-form-urlencoded, el formato de URLSearchParams.
inline std::string formEncode(std::string text) {
    std::string out; const char* digits = "0123456789ABCDEF";
    for (const unsigned char c : text) {
        if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '*' || c == '-' || c == '.' || c == '_') out += static_cast<char>(c);
        else if (c == ' ') out += '+';
        else { out += '%'; out += digits[c >> 4]; out += digits[c & 15]; }
    }
    return out;
}
inline std::string formDecode(std::string text) { for (char& c : text) if (c == '+') c = ' '; return percentDecode(text); }
// Lo que new URL codifica: controles, espacio, comillas, < > y lo que no es ASCII; en la ruta también # ? ` { }.
inline std::string urlEncode(std::string text, std::string extra) {
    std::string out; const char* digits = "0123456789ABCDEF";
    for (const unsigned char c : text) if (c <= 32 || c >= 127 || extra.find(static_cast<char>(c)) != std::string::npos) { out += '%'; out += digits[c >> 4]; out += digits[c & 15]; } else out += static_cast<char>(c);
    return out;
}

}  // namespace ets_node
