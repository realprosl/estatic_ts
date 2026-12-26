#pragma once
// Number(x) de JavaScript: la conversión de un valor primitivo a número.
#include <cmath>
#include <cstdlib>
#include <limits>
#include <string>
#include <type_traits>
#include <variant>
#include "runtime/ets_string.hpp"

namespace ets {

// El espacio en blanco que quita trim(): los de un byte y los de Unicode en UTF-8.
inline std::size_t number_space(const std::string& text, std::size_t at) {
    const unsigned char c = static_cast<unsigned char>(text[at]);
    if (c == ' ' || (c >= 9 && c <= 13)) return 1;
    if (c == 0xC2 && text.compare(at, 2, "\xC2\xA0") == 0) return 2;
    if (c < 0xE1 || at + 3 > text.size()) return 0;
    const std::string three = text.substr(at, 3);
    if (three == "\xE1\x9A\x80" || three == "\xE2\x80\xA8" || three == "\xE2\x80\xA9" || three == "\xE2\x80\xAF" || three == "\xE2\x81\x9F" || three == "\xE3\x80\x80" || three == "\xEF\xBB\xBF") return 3;
    return three >= "\xE2\x80\x80" && three <= "\xE2\x80\x8A" ? 3 : 0;
}

// StringToNumber: "" es 0; decimal, 0x, 0o, 0b o Infinity con espacios a los lados; lo demás, NaN.
inline double to_number(const std::string& text) {
    std::size_t from = 0, to = text.size();
    while (from < to) { const std::size_t size = number_space(text, from); if (size == 0) break; from += size; }
    while (to > from) {
        std::size_t size = 0;
        for (std::size_t back = 1; back <= 3 && back <= to - from; ++back) if (number_space(text, to - back) == back) size = back;
        if (size == 0) break;
        to -= size;
    }
    if (from == to) return 0;
    const std::string body = text.substr(from, to - from);
    const double none = std::numeric_limits<double>::quiet_NaN();
    if (body.size() > 1 && body[0] == '0' && std::string("xXoObB").find(body[1]) != std::string::npos) {
        const int base = body[1] == 'x' || body[1] == 'X' ? 16 : body[1] == 'o' || body[1] == 'O' ? 8 : 2;
        if (body.size() == 2) return none;
        for (std::size_t at = 2; at < body.size(); ++at) {
            const char c = body[at];
            const int digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : 99;
            if (digit >= base) return none;
        }
        // strtod redondea bien las hexadecimales; las otras bases se escriben en binario exacto como hexadecimal.
        std::string bits;
        if (base == 16) return std::strtod(("0x" + body.substr(2)).c_str(), nullptr);
        for (std::size_t at = 2; at < body.size(); ++at) for (int bit = base == 8 ? 2 : 0; bit >= 0; --bit) bits += ((body[at] - '0') >> bit) & 1 ? '1' : '0';
        while (bits.size() % 4 != 0) bits.insert(bits.begin(), '0');
        std::string hex = "0x";
        for (std::size_t at = 0; at < bits.size(); at += 4) hex += "0123456789abcdef"[(bits[at] - '0') * 8 + (bits[at + 1] - '0') * 4 + (bits[at + 2] - '0') * 2 + (bits[at + 3] - '0')];
        return std::strtod(hex.c_str(), nullptr);
    }
    std::size_t at = body[0] == '+' || body[0] == '-' ? 1 : 0, digits = 0;
    if (body.compare(at, std::string::npos, "Infinity") == 0) return body[0] == '-' ? -std::numeric_limits<double>::infinity() : std::numeric_limits<double>::infinity();
    const auto run = [&] { std::size_t count = 0; while (at < body.size() && body[at] >= '0' && body[at] <= '9') { ++at; ++count; } return count; };
    digits = run();
    if (at < body.size() && body[at] == '.') { ++at; digits += run(); }
    if (digits == 0) return none;
    if (at < body.size() && (body[at] == 'e' || body[at] == 'E')) {
        ++at;
        if (at < body.size() && (body[at] == '+' || body[at] == '-')) ++at;
        if (run() == 0) return none;
    }
    return at == body.size() ? std::strtod(body.c_str(), nullptr) : none;
}

// boolean y los enteros nativos; un T | undefined vacío es NaN; una unión, el valor que tenga.
template <typename T>
double to_number(const T& value) {
    if constexpr (std::is_arithmetic_v<T>) return static_cast<double>(value);
    else if constexpr (inspect_optional<T>::value) return value.isPresent() ? to_number(value.value()) : value.isNull() ? 0.0 : std::numeric_limits<double>::quiet_NaN();
    else if constexpr (requires { value.data.index(); }) return std::visit([](const auto& item) { return to_number(item); }, value.data);
    else return to_number(stringify_any(value));
}

// String(x): como al concatenar, -0 es "0".
template <typename T>
std::string to_text(const T& value) {
    if constexpr (std::is_floating_point_v<T>) return value == 0 ? std::string("0") : js_number(static_cast<double>(value));
    else if constexpr (inspect_optional<T>::value) return value.isPresent() ? to_text(value.value()) : stringify_any(value);
    else if constexpr (requires { value.data.index(); }) return std::visit([](const auto& item) { return to_text(item); }, value.data);
    else return stringify_any(value);
}

}  // namespace ets
