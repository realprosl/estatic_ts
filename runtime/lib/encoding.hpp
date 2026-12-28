// runtime/lib/encoding.hpp — Codificación UTF-8, Base64 (WHATWG atob/btoa) y
// conversión directa entre std::string, Uint8Array y ArrayBuffer.
//
// Diseñado para una sola pasada con reserva previa de memoria y tablas O(1).
#pragma once

#include <array>
#include <cstdint>
#include <cstring>
#include <string>
#include <string_view>

#include "runtime/ets_bytes.hpp"
#include "runtime/ets_result.hpp"

namespace ets_encoding_lib {

namespace detail {

inline constexpr std::array<int8_t, 256> makeBase64Table() {
    std::array<int8_t, 256> table{};
    for (int i = 0; i < 256; ++i) table[static_cast<std::size_t>(i)] = -1;
    for (int i = 'A'; i <= 'Z'; ++i) table[static_cast<std::size_t>(i)] = static_cast<int8_t>(i - 'A');
    for (int i = 'a'; i <= 'z'; ++i) table[static_cast<std::size_t>(i)] = static_cast<int8_t>(i - 'a' + 26);
    for (int i = '0'; i <= '9'; ++i) table[static_cast<std::size_t>(i)] = static_cast<int8_t>(i - '0' + 52);
    table[static_cast<std::size_t>('+')] = 62;
    table[static_cast<std::size_t>('/')] = 63;
    return table;
}

inline constexpr std::array<int8_t, 256> kBase64Decode = makeBase64Table();
inline constexpr char kBase64Encode[65] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

inline bool isAsciiWhitespace(unsigned char c) noexcept {
    return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f';
}

inline ets::Result<std::string> decodeUtf8View(std::string_view input, bool fatal, bool ignoreBOM) {
    if (!ignoreBOM && input.size() >= 3 &&
        static_cast<unsigned char>(input[0]) == 0xEF &&
        static_cast<unsigned char>(input[1]) == 0xBB &&
        static_cast<unsigned char>(input[2]) == 0xBF) {
        input.remove_prefix(3);
    }

    const std::size_t size = input.size();
    std::string out;
    bool changed = false;
    std::size_t at = 0;

    while (at < size) {
        const unsigned char lead = static_cast<unsigned char>(input[at]);
        // Camino rápido ASCII (el caso dominante en texto real).
        if (lead < 0x80) {
            const std::size_t start = at;
            do { ++at; } while (at < size && static_cast<unsigned char>(input[at]) < 0x80);
            if (changed) out.append(input.data() + start, at - start);
            continue;
        }

        std::size_t length = 0;
        unsigned char low = 0x80;
        unsigned char high = 0xBF;
        if (lead >= 0xC2 && lead <= 0xDF) {
            length = 2;
        } else if (lead >= 0xE0 && lead <= 0xEF) {
            length = 3;
            if (lead == 0xE0) low = 0xA0;
            if (lead == 0xED) high = 0x9F;
        } else if (lead >= 0xF0 && lead <= 0xF4) {
            length = 4;
            if (lead == 0xF0) low = 0x90;
            if (lead == 0xF4) high = 0x8F;
        }

        std::size_t taken = length == 0 ? 0 : 1;
        while (taken > 0 && taken < length && at + taken < size) {
            const unsigned char cont = static_cast<unsigned char>(input[at + taken]);
            const unsigned char minByte = taken == 1 ? low : 0x80;
            const unsigned char maxByte = taken == 1 ? high : 0xBF;
            if (cont < minByte || cont > maxByte) break;
            ++taken;
        }

        if (length != 0 && taken == length) {
            if (changed) out.append(input.data() + at, length);
            at += length;
            continue;
        }

        if (fatal) {
            return ets::Result<std::string>::failure(
                "The encoded data was not valid for encoding utf-8");
        }
        if (!changed) {
            out.reserve(size + 16);
            out.assign(input.data(), at);
            changed = true;
        }
        out.append("\xEF\xBF\xBD", 3);
        at += taken == 0 ? 1 : taken;
    }

    if (!changed) return ets::Result<std::string>::success(std::string(input));
    return ets::Result<std::string>::success(std::move(out));
}

}  // namespace detail

// TextEncoder.encode: copia única a Uint8Array.
inline ets::TypedArray<std::uint8_t> encodeUtf8(const std::string& text) {
    ets::TypedArray<std::uint8_t> out(text.size());
    if (!text.empty()) {
        std::memcpy(out.data(), text.data(), text.size());
    }
    return out;
}

// TextEncoder.encodeInto: escribe sin partir secuencias UTF-8 y devuelve [read, written].
inline std::vector<double> encodeUtf8Into(const std::string& text, ets::TypedArray<std::uint8_t>&& dest) {
    const std::size_t cap = dest.size();
    const std::size_t size = text.size();
    std::size_t srcAt = 0;
    std::size_t dstAt = 0;
    std::size_t codeUnitsRead = 0;

    while (srcAt < size) {
        const unsigned char lead = static_cast<unsigned char>(text[srcAt]);
        const std::size_t len = lead < 0x80 ? 1 : lead < 0xE0 ? 2 : lead < 0xF0 ? 3 : 4;
        if (srcAt + len > size || dstAt + len > cap) break;
        std::memcpy(dest.data() + dstAt, text.data() + srcAt, len);
        srcAt += len;
        dstAt += len;
        codeUnitsRead += (len == 4 ? 2 : 1);
    }
    return {static_cast<double>(codeUnitsRead), static_cast<double>(dstAt)};
}

// TextDecoder.decode sobre Uint8Array o string de bytes crudos.
inline ets::Result<std::string> decodeUtf8Bytes(
    const ets::TypedArray<std::uint8_t>& bytes, bool fatal, bool ignoreBOM) {
    const std::string_view view(
        bytes.size() > 0 ? reinterpret_cast<const char*>(bytes.data()) : "",
        bytes.size());
    return detail::decodeUtf8View(view, fatal, ignoreBOM);
}

inline ets::Result<std::string> decodeUtf8String(
    const std::string& bytes, bool fatal, bool ignoreBOM) {
    return detail::decodeUtf8View(bytes, fatal, ignoreBOM);
}

// WHATWG btoa: cada carácter debe estar en Latin-1 (U+0000..U+00FF).
inline ets::Result<std::string> btoa(const std::string& input) {
    std::string raw;
    raw.reserve(input.size());

    const std::size_t size = input.size();
    for (std::size_t at = 0; at < size;) {
        const unsigned char c = static_cast<unsigned char>(input[at]);
        if (c < 0x80) {
            raw.push_back(static_cast<char>(c));
            ++at;
            continue;
        }
        if (c >= 0xC2 && c <= 0xC3 && at + 1 < size) {
            const unsigned char c2 = static_cast<unsigned char>(input[at + 1]);
            if ((c2 & 0xC0) == 0x80) {
                const unsigned code = ((c & 0x1Fu) << 6) | (c2 & 0x3Fu);
                if (code <= 0xFFu) {
                    raw.push_back(static_cast<char>(code));
                    at += 2;
                    continue;
                }
            }
        }
        return ets::Result<std::string>::failure(
            "InvalidCharacterError: The string to be encoded contains characters outside of the Latin1 range.");
    }

    const std::size_t n = raw.size();
    std::string out;
    out.reserve(((n + 2) / 3) * 4);
    for (std::size_t at = 0; at < n; at += 3) {
        const std::size_t left = n - at;
        const unsigned b0 = static_cast<unsigned char>(raw[at]);
        const unsigned b1 = left > 1 ? static_cast<unsigned char>(raw[at + 1]) : 0u;
        const unsigned b2 = left > 2 ? static_cast<unsigned char>(raw[at + 2]) : 0u;
        const unsigned triple = (b0 << 16) | (b1 << 8) | b2;
        out.push_back(detail::kBase64Encode[(triple >> 18) & 63u]);
        out.push_back(detail::kBase64Encode[(triple >> 12) & 63u]);
        out.push_back(left > 1 ? detail::kBase64Encode[(triple >> 6) & 63u] : '=');
        out.push_back(left > 2 ? detail::kBase64Encode[triple & 63u] : '=');
    }
    return ets::Result<std::string>::success(std::move(out));
}

// WHATWG atob: ignora espacios ASCII, valida alfabeto y relleno, y devuelve
// los bytes decodificados como caracteres Latin-1 (en UTF-8).
inline ets::Result<std::string> atob(const std::string& input) {
    std::string clean;
    clean.reserve(input.size());
    for (const unsigned char c : input) {
        if (!detail::isAsciiWhitespace(c)) clean.push_back(static_cast<char>(c));
    }

    if ((clean.size() % 4) == 0) {
        if (!clean.empty() && clean.back() == '=') {
            clean.pop_back();
            if (!clean.empty() && clean.back() == '=') clean.pop_back();
        }
    }
    if ((clean.size() % 4) == 1) {
        return ets::Result<std::string>::failure(
            "InvalidCharacterError: The string to be decoded is not correctly encoded.");
    }

    std::string out;
    out.reserve(clean.size());
    unsigned acc = 0;
    int bits = 0;

    for (const unsigned char c : clean) {
        const int8_t val = detail::kBase64Decode[c];
        if (val < 0) {
            return ets::Result<std::string>::failure(
                "InvalidCharacterError: The string to be decoded is not correctly encoded.");
        }
        acc = (acc << 6) | static_cast<unsigned>(val);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            const unsigned char byte = static_cast<unsigned char>((acc >> bits) & 0xFFu);
            if (byte < 0x80) {
                out.push_back(static_cast<char>(byte));
            } else {
                out.push_back(static_cast<char>(0xC0u | (byte >> 6)));
                out.push_back(static_cast<char>(0x80u | (byte & 0x3Fu)));
            }
        }
    }
    return ets::Result<std::string>::success(std::move(out));
}

// Conversiones directas sin bucle byte-a-byte para reutilizar desde fetch/buffer.
inline std::string bytesToRawString(const ets::TypedArray<std::uint8_t>& bytes) {
    if (bytes.size() == 0) return {};
    return std::string(reinterpret_cast<const char*>(bytes.data()), bytes.size());
}

inline ets::ArrayBuffer rawStringToArrayBuffer(const std::string& data) {
    ets::ArrayBuffer buf(data.size());
    if (!data.empty()) {
        std::memcpy(buf.bytes.data(), data.data(), data.size());
    }
    return buf;
}

inline std::string arrayBufferToRawString(const ets::ArrayBuffer& buf) {
    if (buf.bytes.empty()) return {};
    return std::string(reinterpret_cast<const char*>(buf.bytes.data()), buf.bytes.size());
}

}  // namespace ets_encoding_lib
