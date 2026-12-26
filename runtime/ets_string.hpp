#pragma once

#include "runtime/ets_api.hpp"

#include <algorithm>
#include <cctype>
#include <charconv>
#include <cmath>
#include <ostream>
#include <limits>
#include "ets_optional.hpp"
#include <type_traits>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <sstream>
#include <string>
#include <string_view>
#include <tuple>
#include <utility>
#include <vector>

// String API byte-level estilo TypeScript. std::string es UTF-8 bytes; todas
// las operaciones trabajan sobre bytes. charCodeAt = byte 0-255, charAt =
// string de 1 byte. Coherente con el resto del runtime (no se asume UTF-16).

namespace ets {

// ----------------------------------------------------------------------------
// length: numero de bytes (== std::string::size).
// ----------------------------------------------------------------------------
ETS_API double string_length(const std::string& value);

// ----------------------------------------------------------------------------
// charAt(i = 0): string de 1 byte en la posicion i, o "" si fuera de rango.
// ----------------------------------------------------------------------------
ETS_API std::string string_charAt(const std::string& value, double index = 0.0);

// ----------------------------------------------------------------------------
// charCodeAt(i = 0): byte en posicion i como double (0-255), o NaN si fuera
// de rango (como JavaScript).
// ----------------------------------------------------------------------------
ETS_API double string_charCodeAt(const std::string& value, double index = 0.0);

// at(i): byte en i como string; i negativo cuenta desde el final. Fuera de
// rango, undefined (Optional vacío).
ETS_API Optional<std::string> string_at(const std::string& value, double index);

// codePointAt(i): código Unicode del carácter UTF-8 que empieza en el byte i.
// En un byte de continuación devuelve el byte. Fuera de rango, undefined.
ETS_API Optional<double> string_codePointAt(const std::string& value, double index);

// ----------------------------------------------------------------------------
// indexOf(needle, start=0): primera posicion de needle, o -1. Si start < 0 o
// needle vacio, devuelve 0 (TS semantics).
// ----------------------------------------------------------------------------
ETS_API double string_indexOf(const std::string& value, const std::string& needle, double start = 0.0);

// ----------------------------------------------------------------------------
// lastIndexOf(needle, from=infinito): ultima posicion de needle que empieza
// en from o antes, o -1.
// ----------------------------------------------------------------------------
ETS_API double string_lastIndexOf(const std::string& value, const std::string& needle,
                                 double from = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// includes(needle, start=0): true si needle aparece a partir de start.
// ----------------------------------------------------------------------------
ETS_API bool string_includes(const std::string& value, const std::string& needle, double start = 0.0);

// ----------------------------------------------------------------------------
// startsWith(prefix, position=0): true si value empieza por prefix en position.
// ----------------------------------------------------------------------------
ETS_API bool string_startsWith(const std::string& value, const std::string& prefix, double position = 0.0);

// ----------------------------------------------------------------------------
// endsWith(suffix, endPosition=length): true si value[0, endPosition) termina
// por suffix.
// ----------------------------------------------------------------------------
ETS_API bool string_endsWith(const std::string& value, const std::string& suffix,
                            double endPosition = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// slice(start, end=length): substring desde start (puede ser negativo) hasta
// end (negativo cuenta desde el final). Equivalente a JS Array.prototype.slice.
// ----------------------------------------------------------------------------
ETS_API std::string string_slice(const std::string& value, double start = 0.0,
                                double end = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// substring(start, end=length): como slice pero clampea negativos a 0 y
// intercambia start/end si vienen invertidos (TS semantics).
// ----------------------------------------------------------------------------
ETS_API std::string string_substring(const std::string& value, double start,
                                    double end = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// substr(start, length=length-start): como TS legacy substr.
// ----------------------------------------------------------------------------
ETS_API std::string string_substr(const std::string& value, double start,
                                 double length = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// split(separator, limit?): corta por separator (string literal) y devuelve
// como mucho limit partes. Sin regex. Con separator "" separa cada byte.
// ----------------------------------------------------------------------------
ETS_API std::vector<std::string> string_split(const std::string& value, const std::string& separator,
                                             double limit = std::numeric_limits<double>::infinity());

// ----------------------------------------------------------------------------
// trim(): quita espacios (\t \n \r ' ' \v \f) al principio y al final.
// ----------------------------------------------------------------------------
ETS_API std::string string_trim(const std::string& value);

// trimStart / trimEnd
ETS_API std::string string_trimStart(const std::string& value);
ETS_API std::string string_trimEnd(const std::string& value);
// Alias antiguos de TypeScript.
ETS_API std::string string_trimLeft(const std::string& value);
ETS_API std::string string_trimRight(const std::string& value);

// concat(...strings): value seguido de cada argumento.
template <typename... Parts>
inline std::string string_concat(const std::string& value, const Parts&... parts) {
    std::string out = value;
    (out.append(parts), ...);
    return out;
}

// Añade a out el código Unicode code en UTF-8 (fuera de rango, U+FFFD).
ETS_API void append_utf8(std::string& out, double number);

// ----------------------------------------------------------------------------
// toLowerCase / toUpperCase: byte-level usando unsigned char para evitar UB
// con valores >127. NO es Unicode-correct (UTF-8 multibyte pasaria a ASCII
// si toca letras); pero es byte-level y consistente con la regla del runtime.
// ----------------------------------------------------------------------------
ETS_API std::string string_toLowerCase(const std::string& value);
ETS_API std::string string_toUpperCase(const std::string& value);

// ----------------------------------------------------------------------------
// repeat(count): repite el string count veces. count <= 0 -> "".
// ----------------------------------------------------------------------------
ETS_API std::string string_repeat(const std::string& value, double count);

// ----------------------------------------------------------------------------
// padStart(length, pad=" "): rellena al inicio hasta alcanzar length.
// padStart(length) con 1 argumento -> pad por defecto " " (TS semantics).
// ----------------------------------------------------------------------------
ETS_API std::string string_padStart(const std::string& value, double targetLength, const std::string& pad = " ");

// ----------------------------------------------------------------------------
// padEnd(length, pad=" "): rellena al final hasta alcanzar length.
// ----------------------------------------------------------------------------
ETS_API std::string string_padEnd(const std::string& value, double targetLength, const std::string& pad = " ");

// ----------------------------------------------------------------------------
// replace(search, replacement): primera ocurrencia (TS semantics).
// ----------------------------------------------------------------------------
ETS_API std::string string_replace(const std::string& value, const std::string& search, const std::string& replacement);

// ----------------------------------------------------------------------------
// replaceAll(search, replacement): todas las ocurrencias.
// ----------------------------------------------------------------------------
ETS_API std::string string_replaceAll(const std::string& value, const std::string& search, const std::string& replacement);

// ----------------------------------------------------------------------------
// localeCompare(other): comparacion byte-level. < 0 si menor, 0 si igual, > 0
// si mayor. Devuelve -1/0/1 para alinearse con TS que suele devolver +-1.
// ----------------------------------------------------------------------------
ETS_API double string_localeCompare(const std::string& a, const std::string& b);

// ----------------------------------------------------------------------------
// toString: alias identidad (string es ya string).
// ----------------------------------------------------------------------------
ETS_API std::string string_toString(const std::string& value);

// ----------------------------------------------------------------------------
// numberToString: ya esta en ets_core.hpp. Redefinido aqui por consistencia
// para que el codegen pueda llamarlo via ets::string_numberToString.
// Tambien exportado en el namespace global (sin prefijo) para que el
// codegen de `numberToString(x)` (que se emite como llamada libre) lo
// encuentre en el linker.
// ----------------------------------------------------------------------------
// Number.prototype.toString() de JavaScript (#204): los dígitos más cortos que
// recuperan el double y notación decimal salvo si el exponente es < -6 o >= 21
// (3628800 → "3628800", 0.1+0.2 → "0.30000000000000004", 1e21 → "1e+21").
ETS_API std::string js_number(double value);
ETS_API std::string string_numberToString(double value);
ETS_API std::string numberToString(double value);

// ----------------------------------------------------------------------------
// string_size: tamano exacto que ocuparia un double si se serializara con
// string_numberToString. Usado por ets::detail::size_of_part (en
// ets_core.hpp) para pre-reservar buffers en ets::concat.
// ----------------------------------------------------------------------------
ETS_API std::size_t string_size(double value) noexcept;

// ----------------------------------------------------------------------------
// append_to: append optimizado a un std::string sin alocar temporales.
// Para doubles usa to_chars directo al buffer del string (C++20).
// Usado por ets::concat (en ets_core.hpp) bajo el namespace `detail`.
// ----------------------------------------------------------------------------
namespace detail {
ETS_API void append_to(std::string& out, const std::string& s);
ETS_API void append_to(std::string& out, const char* s);
ETS_API void append_to(std::string& out, char c);
ETS_API void append_to(std::string& out, double v);
ETS_API void append_to(std::string& out, float v);
ETS_API void append_to(std::string& out, int v);
ETS_API void append_to(std::string& out, long v);
ETS_API void append_to(std::string& out, long long v);
ETS_API void append_to(std::string& out, unsigned v);
ETS_API void append_to(std::string& out, unsigned long v);
ETS_API void append_to(std::string& out, unsigned long long v);
ETS_API void append_to(std::string& out, bool b);
}  // namespace detail

// ----------------------------------------------------------------------------
// length (alias sin prefijo para templates / sobrecarga). Tambien overloads
// para vector y tuple, como en el archivo original.
// ----------------------------------------------------------------------------
ETS_API double length(const std::string& value);
template <typename T>
inline double length(const std::vector<T>& value) {
    return static_cast<double>(value.size());
}
template <typename... T>
inline double length(const std::tuple<T...>&) {
    return static_cast<double>(sizeof...(T));
}

// ----------------------------------------------------------------------------
// stringify_any: V30.36 helper para string concat con operandos no-string.
// Toma cualquier valor y devuelve su representacion como std::string.
// Usa std::ostringstream que soporta tipos primitivos, std::string,
// y containers con operator<<. Para tipos que no tengan operator<<,
// emite "<unstringifiable>" para que el error sea detectable.
// ----------------------------------------------------------------------------
#include <sstream>
// ----------------------------------------------------------------------------
// inspect: arrays, tuplas, Map, Set y T | undefined con el formato de
// console.log / util.inspect de Node (#214): `[ 1, 2 ]`, `[ 'a' ]`,
// `Map(1) { 'a' => 1 }`, `Set(2) { 1, 2 }`; una línea si cabe en 80 columnas,
// columnas para más de 6 elementos, profundidad 2 y como mucho 100 elementos.
// ----------------------------------------------------------------------------
template <typename T> struct inspect_vector : std::false_type {};
template <typename T, typename A> struct inspect_vector<std::vector<T, A>> : std::true_type {};
template <typename T> struct inspect_tuple : std::false_type {};
template <typename... T> struct inspect_tuple<std::tuple<T...>> : std::true_type {};
template <typename T, typename = void> struct inspect_optional : std::false_type {};
template <typename T> struct inspect_optional<T, std::void_t<decltype(std::declval<const T&>().isPresent()), decltype(std::declval<const T&>().value())>> : std::true_type {};
template <typename T, typename = void> struct inspect_keyed : std::false_type {};
template <typename T> struct inspect_keyed<T, std::void_t<decltype(std::declval<const T&>().data().begin()->second)>> : std::true_type {};
template <typename T, typename = void> struct inspect_set : std::false_type {};
template <typename T> struct inspect_set<T, std::void_t<decltype(*std::declval<const T&>().data().begin()), decltype(std::declval<const T&>().size())>> : std::bool_constant<!inspect_keyed<T>::value> {};
template <typename T, typename = void> struct inspect_boxed_bool : std::false_type {};
template <typename T> struct inspect_boxed_bool<T, std::void_t<decltype(std::declval<const T&>().value)>>
    : std::is_same<std::remove_cv_t<std::remove_reference_t<decltype(std::declval<const T&>().value)>>, bool> {};

template <typename T>
inline constexpr bool inspect_container = inspect_vector<T>::value || inspect_tuple<T>::value || inspect_keyed<T>::value || inspect_set<T>::value;

struct InspectContext {
    int indentation = 0;  // ctx.indentationLvl
    int currentDepth = 0; // ctx.currentDepth
};

// Comillas de Node: simples salvo que el texto las contenga (y no dobles).
ETS_API std::string inspect_string(const std::string& text);

template <typename T> std::string inspect_value(InspectContext& ctx, const T& value, int depth);
// Tipos que se muestran a sí mismos: las referencias de --ref-objects (ets_ref.hpp).
template <typename T> struct inspect_custom : std::false_type {};

// groupArrayElements de Node: con más de 6 elementos, en columnas.
ETS_API std::vector<std::string> inspect_group(const InspectContext& ctx, const std::vector<std::string>& output, bool numbers, bool more);

// reduceToSingleString de Node.
ETS_API std::string inspect_join(const InspectContext& ctx, std::vector<std::string> output, const std::string& base,
                                const std::string& open, const std::string& close, bool array, bool numbers, bool more, int depth);

template <typename T>
inline std::string inspect_entry(InspectContext& ctx, const T& value, int depth) {
    ctx.indentation += 2;
    std::string text = inspect_value(ctx, value, depth);
    ctx.indentation -= 2;
    return text;
}

template <typename T>
std::string inspect_value(InspectContext& ctx, const T& value, int depth) {
    if constexpr (inspect_custom<T>::value) return inspect_custom<T>::show(ctx, value, depth);
    else if constexpr (std::is_same_v<T, std::string>) return inspect_string(value);
    else if constexpr (std::is_same_v<T, bool>) return value ? "true" : "false";
    else if constexpr (inspect_boxed_bool<T>::value) return value.value ? "true" : "false";
    else if constexpr (std::is_floating_point_v<T>) return js_number(static_cast<double>(value));
    else if constexpr (std::is_integral_v<T>) return std::to_string(value);
    else if constexpr (inspect_optional<T>::value) return value.isPresent() ? inspect_value(ctx, value.value(), depth) : std::string(value.isNull() ? "null" : "undefined");
    else if constexpr (inspect_container<T>) {
        const std::string kind = inspect_keyed<T>::value ? "Map" : inspect_set<T>::value ? "Set" : "Array";
        std::string base;
        if constexpr (inspect_keyed<T>::value || inspect_set<T>::value) base = kind + "(" + std::to_string(value.size()) + ")";
        if (depth > 2) return "[" + kind + "]";
        ctx.currentDepth = depth;
        std::vector<std::string> output;
        bool numbers = true, more = false;
        if constexpr (inspect_vector<T>::value) {
            using E = typename T::value_type;
            numbers = std::is_arithmetic_v<E> && !std::is_same_v<E, bool>;
            if (value.empty()) return "[]";
            const std::size_t shown = std::min<std::size_t>(value.size(), 100);
            for (std::size_t i = 0; i < shown; ++i) output.push_back(inspect_entry(ctx, value[i], depth + 1));
            if (value.size() > shown) {
                const std::size_t rest = value.size() - shown;
                output.push_back("... " + std::to_string(rest) + " more item" + (rest > 1 ? "s" : ""));
                more = true;
            }
        } else if constexpr (inspect_tuple<T>::value) {
            numbers = false;
            std::apply([&](const auto&... item) { (output.push_back(inspect_entry(ctx, item, depth + 1)), ...); }, value);
            if (output.empty()) return "[]";
        } else if constexpr (inspect_keyed<T>::value) {
            if (value.size() == 0) return base + " {}";
            for (const auto& pair : value.data()) output.push_back(inspect_entry(ctx, pair.first, depth + 1) + " => " + inspect_entry(ctx, pair.second, depth + 1));
        } else {
            if (value.size() == 0) return base + " {}";
            for (const auto& item : value.data()) output.push_back(inspect_entry(ctx, item, depth + 1));
        }
        const bool array = inspect_vector<T>::value || inspect_tuple<T>::value;
        return inspect_join(ctx, output, base, array ? "[" : "{", array ? "]" : "}", array, numbers, more, depth);
    } else {
        std::ostringstream text;
        if constexpr (requires { text << value; }) text << value; else text << "[Object]";
        return text.str();
    }
}

// Escribe un valor como lo mostraría JavaScript: true/false y números con
// js_number (#204, #208), contenedores como util.inspect (#214); el resto con
// su operator<<.
template <typename T>
inline void display(std::ostream& out, const T& value) {
    if constexpr (std::is_same_v<T, bool>) out << (value ? "true" : "false");
    else if constexpr (std::is_floating_point_v<T>) out << js_number(static_cast<double>(value));
    else if constexpr (inspect_custom<T>::value || inspect_container<T> || inspect_boxed_bool<T>::value) { InspectContext ctx; out << inspect_value(ctx, value, 0); }
    else if constexpr (inspect_optional<T>::value) { if (value.isPresent()) display(out, value.value()); else out << (value.isNull() ? "null" : "undefined"); }
    else out << value;
}
template <typename T>
inline std::string stringify_any(const T& value) {
    std::ostringstream oss;
    display(oss, value);
    return oss.str();
}

}  // namespace ets

// `String` global: String.fromCharCode(...) y String.fromCodePoint(...).
// Cada código se escribe en UTF-8; fromCharCode toma el código módulo 2^16.
struct ets_string_object {
    template <typename... Codes>
    static std::string fromCharCode(const Codes&... codes) {
        std::string out;
        (ets::append_utf8(out, static_cast<double>(static_cast<std::uint16_t>(static_cast<std::int64_t>(std::isnan(static_cast<double>(codes)) ? 0.0 : static_cast<double>(codes))))), ...);
        return out;
    }
    template <typename... Codes>
    static std::string fromCodePoint(const Codes&... codes) {
        std::string out;
        (ets::append_utf8(out, static_cast<double>(codes)), ...);
        return out;
    }
};
inline ets_string_object String{};

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_string.cpp"
#endif
