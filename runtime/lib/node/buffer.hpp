// Codificaciones de node/buffer.ts: los bytes van en un std::string.
#pragma once
#include <string>

namespace ets_node {

// UTF-8 válido: cada secuencia incorrecta pasa a ser U+FFFD, como en Node (WHATWG).
inline std::string utf8(const std::string& bytes) {
    std::string out; bool changed = false; std::size_t at = 0; const std::size_t size = bytes.size();
    const auto byte = [&](std::size_t k) { return static_cast<unsigned char>(bytes[k]); };
    while (at < size) {
        const unsigned char lead = byte(at); std::size_t length = 0; unsigned char low = 0x80, high = 0xBF;
        if (lead < 0x80) length = 1;
        else if (lead >= 0xC2 && lead <= 0xDF) length = 2;
        else if (lead >= 0xE0 && lead <= 0xEF) { length = 3; if (lead == 0xE0) low = 0xA0; if (lead == 0xED) high = 0x9F; }
        else if (lead >= 0xF0 && lead <= 0xF4) { length = 4; if (lead == 0xF0) low = 0x90; if (lead == 0xF4) high = 0x8F; }
        std::size_t taken = length == 0 ? 0 : 1;
        while (taken > 0 && taken < length && at + taken < size && byte(at + taken) >= (taken == 1 ? low : 0x80) && byte(at + taken) <= (taken == 1 ? high : 0xBF)) ++taken;
        if (length != 0 && taken == length) { if (changed) out.append(bytes, at, length); at += length; continue; }
        if (!changed) { out.assign(bytes, 0, at); changed = true; }
        out += "\xEF\xBF\xBD"; at += taken == 0 ? 1 : taken;
    }
    return changed ? out : bytes;
}
inline std::string base64(const std::string& bytes, bool url) {
    const char* digits = url ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" : "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out; std::size_t at = 0;
    for (; at < bytes.size(); at += 3) {
        const std::size_t left = bytes.size() - at; unsigned group = 0;
        for (std::size_t k = 0; k < 3; ++k) group = group << 8 | (k < left ? static_cast<unsigned char>(bytes[at + k]) : 0u);
        out += digits[group >> 18 & 63]; out += digits[group >> 12 & 63];
        if (left > 1) out += digits[group >> 6 & 63]; else if (!url) out += '=';
        if (left > 2) out += digits[group & 63]; else if (!url) out += '=';
    }
    return out;
}
inline std::string fromBase64(const std::string& text) {
    std::string out; unsigned group = 0; int bits = 0;
    for (const char c : text) {
        int value = -1;
        if (c >= 'A' && c <= 'Z') value = c - 'A'; else if (c >= 'a' && c <= 'z') value = c - 'a' + 26; else if (c >= '0' && c <= '9') value = c - '0' + 52;
        else if (c == '+' || c == '-') value = 62; else if (c == '/' || c == '_') value = 63; else if (c == '=') break;
        if (value < 0) continue;
        group = group << 6 | static_cast<unsigned>(value); bits += 6;
        if (bits >= 8) { bits -= 8; out += static_cast<char>(group >> bits & 255); }
    }
    return out;
}
inline int hexDigit(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
// De bytes a texto y al revés, con el nombre de la codificación en Node.
inline std::string decode(const std::string& bytes, const std::string& encoding) {
    if (encoding == "hex") { std::string out; for (const unsigned char c : bytes) { out += "0123456789abcdef"[c >> 4]; out += "0123456789abcdef"[c & 15]; } return out; }
    if (encoding == "base64" || encoding == "base64url") return base64(bytes, encoding == "base64url");
    if (encoding == "latin1" || encoding == "binary" || encoding == "ascii") {
        std::string out; for (unsigned char c : bytes) { if (encoding == "ascii") c &= 127; if (c < 128) out += static_cast<char>(c); else { out += static_cast<char>(0xC0 | c >> 6); out += static_cast<char>(0x80 | (c & 63)); } } return out;
    }
    return utf8(bytes);
}
inline std::string encode(const std::string& text, const std::string& encoding) {
    if (encoding == "hex") { std::string out; for (std::size_t at = 0; at + 1 < text.size(); at += 2) { const int high = hexDigit(text[at]), low = hexDigit(text[at + 1]); if (high < 0 || low < 0) break; out += static_cast<char>(high << 4 | low); } return out; }
    if (encoding == "base64" || encoding == "base64url") return fromBase64(text);
    if (encoding == "latin1" || encoding == "binary" || encoding == "ascii") {
        // Un carácter, un byte: el byte bajo de su código.
        std::string out; const std::string valid = utf8(text);
        for (std::size_t at = 0; at < valid.size();) {
            const unsigned char lead = static_cast<unsigned char>(valid[at]); const int length = lead < 0x80 ? 1 : lead < 0xE0 ? 2 : lead < 0xF0 ? 3 : 4;
            unsigned code = length == 1 ? lead : lead & (0xFF >> (length + 1)); for (int k = 1; k < length; ++k) code = code << 6 | (static_cast<unsigned char>(valid[at + k]) & 63u);
            if (code > 0xFFFF) { code -= 0x10000; out += static_cast<char>(code >> 10 & 255); out += static_cast<char>(code & 255); } else out += static_cast<char>(code & 255);
            at += static_cast<std::size_t>(length);
        }
        return out;
    }
    return text;
}

}  // namespace ets_node
