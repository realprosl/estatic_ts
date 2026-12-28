// runtime/lib/url.hpp — Codificación/decodificación URI (ECMA-262) y helpers
// WHATWG URL con tablas constexpr O(1) y reserva de capacidad en una pasada.
#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <string_view>

#include "runtime/ets_result.hpp"

namespace ets_url_lib {

namespace detail {

inline constexpr char kHexUpper[17] = "0123456789ABCDEF";

inline constexpr int hexVal(unsigned char c) noexcept {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

inline constexpr std::array<bool, 256> makeTable(std::string_view allowed) {
    std::array<bool, 256> table{};
    for (int c = '0'; c <= '9'; ++c) table[static_cast<std::size_t>(c)] = true;
    for (int c = 'A'; c <= 'Z'; ++c) table[static_cast<std::size_t>(c)] = true;
    for (int c = 'a'; c <= 'z'; ++c) table[static_cast<std::size_t>(c)] = true;
    for (const char ch : allowed) {
        table[static_cast<unsigned char>(ch)] = true;
    }
    return table;
}

// ECMA-262: uriUnescaped = Alpha | DecimalDigit | - _ . ! ~ * ' ( )
inline constexpr std::array<bool, 256> kUriComponentSafe = makeTable("-_.!~*'()");
// ECMA-262: uriReserved | # | uriUnescaped
inline constexpr std::array<bool, 256> kUriSafe = makeTable("-_.!~*'();/?:@&=+$,#");
// ECMA-262: decodeURI preserva secuencias escapadas de uriReserved | #
inline constexpr std::array<bool, 256> kUriReserved = [] {
    std::array<bool, 256> table{};
    for (const char ch : std::string_view(";/?:@&=+$,#")) {
        table[static_cast<unsigned char>(ch)] = true;
    }
    return table;
}();
inline constexpr std::array<bool, 256> kFilePathSafe = makeTable("/-_.!~*'()$&+,;=:@[]|");
inline constexpr std::array<bool, 256> kFormSafe = makeTable("*-._");

inline void appendPercent(std::string& out, unsigned char byte) {
    out.push_back('%');
    out.push_back(kHexUpper[byte >> 4]);
    out.push_back(kHexUpper[byte & 0x0Fu]);
}

inline std::string encodeWithTable(std::string_view text, const std::array<bool, 256>& safe) {
    std::string out;
    out.reserve(text.size());
    for (const char raw : text) {
        const unsigned char c = static_cast<unsigned char>(raw);
        if (safe[c]) {
            out.push_back(raw);
        } else {
            appendPercent(out, c);
        }
    }
    return out;
}

inline ets::Result<std::string> decodeWithMode(std::string_view text, bool preserveReserved) {
    std::string out;
    out.reserve(text.size());
    const std::size_t size = text.size();

    for (std::size_t at = 0; at < size;) {
        if (text[at] != '%') {
            out.push_back(text[at]);
            ++at;
            continue;
        }
        if (at + 2 >= size) {
            return ets::Result<std::string>::failure("URI malformed");
        }
        const int hi = hexVal(static_cast<unsigned char>(text[at + 1]));
        const int lo = hexVal(static_cast<unsigned char>(text[at + 2]));
        if (hi < 0 || lo < 0) {
            return ets::Result<std::string>::failure("URI malformed");
        }
        const unsigned char lead = static_cast<unsigned char>((hi << 4) | lo);

        if (lead < 0x80) {
            if (preserveReserved && kUriReserved[lead]) {
                out.append(text.data() + at, 3);
            } else {
                out.push_back(static_cast<char>(lead));
            }
            at += 3;
            continue;
        }

        // Secuencia UTF-8 percent-encoded (2..4 bytes) con validación estricta.
        std::size_t len = 0;
        unsigned char minSecond = 0x80;
        unsigned char maxSecond = 0xBF;
        if (lead >= 0xC2 && lead <= 0xDF) {
            len = 2;
        } else if (lead >= 0xE0 && lead <= 0xEF) {
            len = 3;
            if (lead == 0xE0) minSecond = 0xA0;
            if (lead == 0xED) maxSecond = 0x9F;
        } else if (lead >= 0xF0 && lead <= 0xF4) {
            len = 4;
            if (lead == 0xF0) minSecond = 0x90;
            if (lead == 0xF4) maxSecond = 0x8F;
        } else {
            return ets::Result<std::string>::failure("URI malformed");
        }

        if (at + len * 3 > size) {
            return ets::Result<std::string>::failure("URI malformed");
        }

        char seq[4];
        seq[0] = static_cast<char>(lead);
        for (std::size_t k = 1; k < len; ++k) {
            const std::size_t pos = at + k * 3;
            if (text[pos] != '%') return ets::Result<std::string>::failure("URI malformed");
            const int bHi = hexVal(static_cast<unsigned char>(text[pos + 1]));
            const int bLo = hexVal(static_cast<unsigned char>(text[pos + 2]));
            if (bHi < 0 || bLo < 0) return ets::Result<std::string>::failure("URI malformed");
            const unsigned char b = static_cast<unsigned char>((bHi << 4) | bLo);
            const unsigned char loBound = k == 1 ? minSecond : 0x80;
            const unsigned char hiBound = k == 1 ? maxSecond : 0xBF;
            if (b < loBound || b > hiBound) return ets::Result<std::string>::failure("URI malformed");
            seq[k] = static_cast<char>(b);
        }
        out.append(seq, len);
        at += len * 3;
    }
    return ets::Result<std::string>::success(std::move(out));
}

}  // namespace detail

inline std::string encodeURIComponent(const std::string& text) {
    return detail::encodeWithTable(text, detail::kUriComponentSafe);
}

inline std::string encodeURI(const std::string& text) {
    return detail::encodeWithTable(text, detail::kUriSafe);
}

inline ets::Result<std::string> decodeURIComponent(const std::string& text) {
    return detail::decodeWithMode(text, /*preserveReserved=*/false);
}

inline ets::Result<std::string> decodeURI(const std::string& text) {
    return detail::decodeWithMode(text, /*preserveReserved=*/true);
}

inline std::string percentDecode(const std::string& text) {
    std::string out;
    out.reserve(text.size());
    const std::size_t size = text.size();
    for (std::size_t at = 0; at < size; ++at) {
        if (text[at] == '%' && at + 2 < size) {
            const int hi = detail::hexVal(static_cast<unsigned char>(text[at + 1]));
            const int lo = detail::hexVal(static_cast<unsigned char>(text[at + 2]));
            if (hi >= 0 && lo >= 0) {
                out.push_back(static_cast<char>((hi << 4) | lo));
                at += 2;
                continue;
            }
        }
        out.push_back(text[at]);
    }
    return out;
}

inline std::string percentEncodePath(const std::string& path) {
    return detail::encodeWithTable(path, detail::kFilePathSafe);
}

inline std::string formEncode(const std::string& text) {
    std::string out;
    out.reserve(text.size());
    for (const char raw : text) {
        const unsigned char c = static_cast<unsigned char>(raw);
        if (detail::kFormSafe[c]) {
            out.push_back(raw);
        } else if (c == ' ') {
            out.push_back('+');
        } else {
            detail::appendPercent(out, c);
        }
    }
    return out;
}

inline std::string formDecode(std::string text) {
    for (char& c : text) {
        if (c == '+') c = ' ';
    }
    return percentDecode(text);
}

inline std::string urlEncode(const std::string& text, const std::string& extra) {
    std::string out;
    out.reserve(text.size());
    for (const char raw : text) {
        const unsigned char c = static_cast<unsigned char>(raw);
        if (c <= 32 || c >= 127 || extra.find(raw) != std::string::npos) {
            detail::appendPercent(out, c);
        } else {
            out.push_back(raw);
        }
    }
    return out;
}

}  // namespace ets_url_lib
