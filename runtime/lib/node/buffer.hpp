// node/buffer.ts: los bytes, en un std::string que comparten las vistas, y sus codificaciones.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <string_view>
#include <type_traits>
#include "runtime/ets_string.hpp"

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

// Los bytes de un Buffer son un tramo (desde, cuántos) de un string que comparten todas sus vistas.
inline std::string_view window(const std::string& bytes, double from, double count) {
    return std::string_view(bytes).substr(static_cast<std::size_t>(from), static_cast<std::size_t>(count));
}
// Un RangeError de Node. Lo que lanza lo pone buffer_throws.ts; sin --exceptions, el programa termina.
// Dentro de una función: una variable global con constructor obligaría a enlazar también el bucle de eventos.
inline std::function<void(std::string, std::string)>& bufferFailure() { static thread_local std::function<void(std::string, std::string)> handler; return handler; }
template <typename F> void onBufferFailure(F handler) { bufferFailure() = [handler](std::string code, std::string message) mutable { handler(std::move(code), std::move(message)); }; }
[[noreturn]] inline void bufferFail(const std::string& code, const std::string& message) {
    if (bufferFailure()) bufferFailure()(code, message);
    std::fflush(stdout);
    std::fprintf(stderr, "RangeError%s: %s\n", code.empty() ? "" : (" [" + code + "]").c_str(), message.c_str());
    std::exit(1);
}
[[noreturn]] inline void bufferRange(const char* name, const std::string& range, double received) {
    std::string shown = ets::js_number(received);
    if (std::trunc(received) == received && std::fabs(received) > 4294967296.0 && !std::isinf(received)) {
        const std::size_t start = shown[0] == '-' ? 1 : 0;
        for (std::size_t at = shown.size(); at >= start + 4; at -= 3) shown.insert(at - 3, "_");
    }
    bufferFail("ERR_OUT_OF_RANGE", std::string("The value of \"") + name + "\" is out of range. It must be " + range + ". Received " + shown);
}
inline double whole(double value) { return std::isnan(value) ? 0 : std::trunc(value); }
inline double clampIndex(double index, double length) {
    double at = whole(index); if (at < 0) at += length;
    return at < 0 ? 0 : at > length ? length : at;
}
inline std::size_t allocSize(double size) {
    if (!(size >= 0 && size <= 9007199254740991.0)) bufferRange("size", ">= 0 && <= 9007199254740991", size);
    if (size > 4294967296.0) bufferFail("", "Array buffer allocation failed");
    return static_cast<std::size_t>(size);
}
inline char lowByte(double value) { return std::isfinite(value) ? static_cast<char>(static_cast<unsigned char>(static_cast<long long>(std::fmod(value, 256.0)))) : '\0'; }
inline std::string allocBytes(double size, const std::string& fill) {
    const std::size_t n = allocSize(size);
    if (fill.size() <= 1) return std::string(n, fill.empty() ? '\0' : fill[0]);
    std::string out; out.reserve(n);
    while (out.size() + fill.size() <= n) out.append(fill);
    out.append(fill, 0, n - out.size());
    return out;
}
inline std::string allocFillByte(double size, double value) { return std::string(allocSize(size), lowByte(value)); }
template <typename List> std::string fromNumbers(const List& values) { std::string out; out.reserve(values.size()); for (const double value : values) out += lowByte(value); return out; }
inline std::string viewBytes(const std::string& bytes, double from, double count) { return std::string(window(bytes, from, count)); }
inline std::string viewText(const std::string& bytes, double from, double count, const std::string& encoding) {
    if (from == 0 && count == static_cast<double>(bytes.size())) return decode(bytes, encoding);
    return decode(viewBytes(bytes, from, count), encoding);
}
inline double compareViews(const std::string& a, double aFrom, double aCount, const std::string& b, double bFrom, double bCount) {
    const int order = window(a, aFrom, aCount).compare(window(b, bFrom, bCount));
    return order < 0 ? -1 : order > 0 ? 1 : 0;
}
inline double indexOfBytes(const std::string& bytes, double from, double count, const std::string& needle, double offset) {
    const std::size_t found = window(bytes, from, count).find(needle, static_cast<std::size_t>(clampIndex(offset, count)));
    return found == std::string_view::npos ? -1 : static_cast<double>(found);
}
inline double byteAt(const std::string& bytes, double from, double count, double index) {
    double at = whole(index); if (at < 0) at += count;
    return at < 0 || at >= count ? -1 : static_cast<double>(static_cast<unsigned char>(bytes[static_cast<std::size_t>(from + at)]));
}
// Los mismos errores, y en el mismo orden, que lib/internal/buffer.js.
inline void checkOffset(double offset, double width, double count) {
    if (offset >= 0 && offset + width <= count && std::trunc(offset) == offset) return;
    if (std::floor(offset) != offset) bufferRange("offset", "an integer", offset);
    if (count < width) bufferFail("ERR_BUFFER_OUT_OF_BOUNDS", "Attempt to access memory outside buffer bounds");
    bufferRange("offset", ">= 0 and <= " + ets::js_number(count - width), offset);
}
inline double readInt(const std::string& bytes, double from, double count, double offset, double width, bool bigEndian, bool isSigned) {
    checkOffset(offset, width, count);
    const std::size_t w = static_cast<std::size_t>(width), at = static_cast<std::size_t>(from + offset);
    std::uint32_t acc = 0;
    for (std::size_t k = 0; k < w; ++k) acc |= static_cast<std::uint32_t>(static_cast<unsigned char>(bytes[at + k])) << (8 * (bigEndian ? w - 1 - k : k));
    if (!isSigned) return acc;
    return w == 1 ? static_cast<std::int8_t>(acc) : w == 2 ? static_cast<std::int16_t>(acc) : static_cast<std::int32_t>(acc);
}
// Un ref<string> del dialecto: lo que se escribe queda en el string de quien llama.
template <typename Bytes> requires std::is_same_v<std::remove_reference_t<Bytes>, std::string> double writeInt(Bytes&& bytes, double from, double count, double value, double offset, double width, bool bigEndian, bool isSigned) {
    const double span = std::ldexp(1.0, static_cast<int>(width) * 8), low = isSigned ? -span / 2 : 0, high = isSigned ? span / 2 - 1 : span - 1;
    if (value < low || value > high) bufferRange("value", ">= " + ets::js_number(low) + " and <= " + ets::js_number(high), value);
    checkOffset(offset, width, count);
    const std::size_t w = static_cast<std::size_t>(width), at = static_cast<std::size_t>(from + offset);
    const std::uint32_t v = static_cast<std::uint32_t>(static_cast<std::int64_t>(whole(value)));
    for (std::size_t k = 0; k < w; ++k) bytes[at + k] = static_cast<char>(v >> (8 * (bigEndian ? w - 1 - k : k)) & 0xFF);
    return offset + width;
}
// target y source pueden ser vistas de la misma memoria, incluso solapadas.
template <typename Bytes> requires std::is_same_v<std::remove_reference_t<Bytes>, std::string> double copyBytes(Bytes&& target, double targetFrom, double targetCount, const std::string& source, double sourceFrom, double sourceCount, double targetStart, double sourceStart, double sourceEnd) {
    const double to = whole(targetStart), start = whole(sourceStart), end = whole(sourceEnd);
    if (to < 0) bufferRange("targetStart", ">= 0", to);
    if (start < 0 || start > sourceCount) bufferRange("sourceStart", ">= 0 && <= " + ets::js_number(sourceCount), start);
    if (end < 0) bufferRange("sourceEnd", ">= 0", end);
    if (to >= targetCount || start >= end) return 0;
    const double count = std::min(std::min(end, sourceCount) - start, targetCount - to);
    if (count <= 0) return 0;
    std::memmove(target.data() + static_cast<std::size_t>(targetFrom + to), source.data() + static_cast<std::size_t>(sourceFrom + start), static_cast<std::size_t>(count));
    return count;
}

inline double readFloat(const std::string& bytes, double from, double count, double offset, bool bigEndian) {
    checkOffset(offset, 4, count);
    const std::size_t off = static_cast<std::size_t>(from + offset);
    std::uint8_t raw[4];
    for (std::size_t k = 0; k < 4; ++k) raw[k] = static_cast<std::uint8_t>(bytes[off + (bigEndian ? 3 - k : k)]);
    float val = 0.0f;
    std::memcpy(&val, raw, 4);
    return static_cast<double>(val);
}

inline double readDouble(const std::string& bytes, double from, double count, double offset, bool bigEndian) {
    checkOffset(offset, 8, count);
    const std::size_t off = static_cast<std::size_t>(from + offset);
    std::uint8_t raw[8];
    for (std::size_t k = 0; k < 8; ++k) raw[k] = static_cast<std::uint8_t>(bytes[off + (bigEndian ? 7 - k : k)]);
    double val = 0.0;
    std::memcpy(&val, raw, 8);
    return val;
}

template <typename Bytes> requires std::is_same_v<std::remove_reference_t<Bytes>, std::string> double writeFloat(Bytes&& bytes, double from, double count, double value, double offset, bool bigEndian) {
    checkOffset(offset, 4, count);
    const std::size_t off = static_cast<std::size_t>(from + offset);
    const float f = static_cast<float>(value);
    std::uint8_t raw[4];
    std::memcpy(raw, &f, 4);
    for (std::size_t k = 0; k < 4; ++k) bytes[off + (bigEndian ? 3 - k : k)] = static_cast<char>(raw[k]);
    return offset + 4;
}

template <typename Bytes> requires std::is_same_v<std::remove_reference_t<Bytes>, std::string> double writeDouble(Bytes&& bytes, double from, double count, double value, double offset, bool bigEndian) {
    checkOffset(offset, 8, count);
    const std::size_t off = static_cast<std::size_t>(from + offset);
    std::uint8_t raw[8];
    std::memcpy(raw, &value, 8);
    for (std::size_t k = 0; k < 8; ++k) bytes[off + (bigEndian ? 7 - k : k)] = static_cast<char>(raw[k]);
    return offset + 8;
}

template <typename Bytes> requires std::is_same_v<std::remove_reference_t<Bytes>, std::string> void fillRange(Bytes&& bytes, double from, double count, const std::string& pattern, double offset, double end) {
    const double sRel = clampIndex(offset, count), eRel = clampIndex(end, count);
    if (eRel <= sRel) return;
    const std::size_t s = static_cast<std::size_t>(from + sRel), e = static_cast<std::size_t>(from + eRel);
    if (pattern.empty()) {
        std::memset(bytes.data() + s, 0, e - s);
        return;
    }
    const std::size_t pLen = pattern.size();
    for (std::size_t at = s; at < e; ++at) {
        bytes[at] = pattern[(at - s) % pLen];
    }
}

}  // namespace ets_node

