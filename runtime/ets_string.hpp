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
// s?.[i]: como s[i], sin contar desde el final si i es negativo.
inline Optional<std::string> string_item(const std::string& value, double index) { return index >= 0 && index == static_cast<double>(static_cast<std::size_t>(index)) ? string_at(value, index) : Optional<std::string>::none(); }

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
// (Usa std::ostringstream ya incluido al inicio de esta cabecera.)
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

// La clave de un objeto: sin comillas si es un identificador.
template <typename K> std::string inspect_key(InspectContext& ctx, const K& key) {
    std::string text; if constexpr (std::is_convertible_v<const K&, std::string>) text = key; else text = inspect_value(ctx, key, 0);
    bool name = !text.empty() && !(text[0] >= '0' && text[0] <= '9');
    for (const char c : text) if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '$')) name = false;
    return name ? text : inspect_string(text);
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
        if constexpr (requires { value.record; }) if (depth > 2 && value.record) return "[Object]";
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
            bool plain = false; if constexpr (requires { value.record; }) plain = value.record;
            if (plain) {
                base.clear(); if (value.size() == 0) return "{}";
                for (const auto& pair : value.data()) output.push_back(inspect_key(ctx, pair.first) + ": " + inspect_entry(ctx, pair.second, depth + 1));
                return inspect_join(ctx, output, base, "{", "}", false, false, false, depth);
            }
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

// console.log de un objeto: `Dog { name: 'Toby' }` y `{ a: 1 }`, como Node. El código generado da los
// campos (ets_fields), el nombre de la clase (ets_class) y qué campos son opcionales (ets_optional).
// El carácter (punto de código) que empieza en at, que avanza hasta el siguiente: for (const c of texto).
template <typename I> std::string string_next(const std::string& text, I& at) {
    const auto from = static_cast<std::size_t>(at); const auto lead = static_cast<unsigned char>(text.at(from)); std::size_t size = lead < 0xC0 ? 1 : lead < 0xE0 ? 2 : lead < 0xF0 ? 3 : 4; size = std::min(size, text.size() - from);
    at = static_cast<I>(from + size); return text.substr(from, size);
}
// Un Date de estatic:date guarda sus milisegundos en __date: se ve (y se escribe en JSON) como en Node.
inline std::string date_text(double time) {
    if (time != time) return "Invalid Date";
    const double days = std::floor(time / 86400000.0); long long rest = static_cast<long long>(time - days * 86400000.0); const long long z = static_cast<long long>(days) + 719468;
    const long long era = (z >= 0 ? z : z - 146096) / 146097; const long long doe = z - era * 146097; const long long yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    const long long doy = doe - (365 * yoe + yoe / 4 - yoe / 100); const long long mp = (5 * doy + 2) / 153; const long long day = doy - (153 * mp + 2) / 5 + 1; const long long month = mp < 10 ? mp + 3 : mp - 9; const long long year = yoe + era * 400 + (month <= 2 ? 1 : 0);
    char out[64]; std::snprintf(out, sizeof out, year < 0 || year > 9999 ? "%+07lld-%02lld-%02lldT%02lld:%02lld:%02lld.%03lldZ" : "%04lld-%02lld-%02lldT%02lld:%02lld:%02lld.%03lldZ", year, month, day, rest / 3600000, rest / 60000 % 60, rest / 1000 % 60, rest % 1000);
    return out;
}
template <typename T> bool date_value(const T& value, double& time) {
    bool found = false; value.ets_fields([&](const char* key, const auto& field) { if constexpr (requires { field.get(); }) if constexpr (std::is_same_v<std::remove_cvref_t<decltype(field.get())>, double>) if (std::string_view(key) == "__date") { time = field.get(); found = true; } });
    return found;
}
struct InspectField { template <typename F> void operator()(const char*, const F&) const {} };
template <typename T> concept InspectRecord = requires(const T& value) { value.ets_fields(InspectField{}); };
// Una interfaz con métodos guarda una caja por cada clase que la cumple.
template <typename T> struct inspect_boxes : std::false_type {};
template <typename... A> struct inspect_boxes<std::variant<A...>> : std::bool_constant<(... && (std::is_same_v<A, std::monostate> || requires(const A& box) { box.get(); }))> {};
template <typename T> concept InspectInterface = !InspectRecord<T> && requires(const T& value) { value.data; } && inspect_boxes<std::remove_cvref_t<decltype(std::declval<const T&>().data)>>::value;
// Un rc<T> o un ptr<T>: se ve el objeto, y un objeto dentro de sí mismo, como [Circular *1].
template <typename T> concept InspectShared = requires(const T& value) { *value; static_cast<bool>(value); value.get(); typename T::element_type; };
// current: el objeto compartido que se va a mostrar, hasta que inspect_object lo recoge.
struct InspectOpen { std::vector<const void*> open; std::vector<const void*> circular; const void* current = nullptr; };
inline thread_local InspectOpen inspect_open;
template <typename T> std::string inspect_object(InspectContext& ctx, const T& value, int depth) {
    if (double time = 0; date_value(value, time)) return date_text(time);
    const void* self = std::exchange(inspect_open.current, nullptr);
    std::string name; if constexpr (requires { T::ets_class; }) name = T::ets_class;
    constexpr bool failure = requires { T::ets_error; };
    std::string label;
    if constexpr (failure) {
        std::string message;
        value.ets_fields([&](const char* key, const auto& field) { if constexpr (std::is_same_v<std::remove_cvref_t<decltype(field.get())>, std::string>) { if (std::string_view(key) == "name") label = field.get(); if (std::string_view(key) == "message") message = field.get(); } });
        if (label == "Error" && name != "BaseError") label = name;
        label = "[" + label + (message.empty() ? "" : ": " + message) + "]";
    } else if (depth > 2) return "[" + (name.empty() ? std::string("Object") : name) + "]"; else label = name;
    ctx.currentDepth = depth; std::vector<std::string> output;
    const auto add = [&](std::string_view key, const auto& field, bool optional) {
        using V = std::remove_cvref_t<decltype(field)>;
        // Un campo opcional que nadie ha escrito no existe en el objeto de JavaScript.
        if constexpr (inspect_optional<V>::value) if (optional && !field.isPresent() && !field.isNull()) return;
        bool plain = !key.empty() && !(key[0] >= '0' && key[0] <= '9'); for (const char c : key) if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '$')) plain = false;
        std::string text = plain ? std::string(key) : inspect_string(std::string(key)); if (key == "[cause]") text = key;
        if constexpr (requires { typename V::result_type; }) output.push_back(text + ": [Function: " + std::string(key) + "]"); else output.push_back(text + ": " + inspect_entry(ctx, field, depth + 1));
    };
    value.ets_fields([&](const char* key, const auto& field) {
        const std::string_view plain = key; bool optional = false;
        if constexpr (failure) { if (plain == "name" || plain == "message") return; if (plain == "cause") { add("[cause]", field.get(), true); return; } }
        if constexpr (requires { T::ets_optional; }) optional = std::string_view(T::ets_optional).find("," + std::string(plain) + ",") != std::string_view::npos;
        if constexpr (inspect_keyed<std::remove_cvref_t<decltype(field.get())>>::value) if (plain == "#resto") { for (const auto& pair : field.get().data()) if constexpr (std::is_same_v<std::remove_cvref_t<decltype(pair.first)>, std::string>) add(pair.first, pair.second, false); return; }
        add(plain, field.get(), optional);
    });
    if (output.empty()) return failure ? label : label.empty() ? "{}" : label + " {}";
    // Una referencia circular se marca antes de decidir si cabe en una línea, como Node.
    std::string mark; const auto& circular = inspect_open.circular; for (std::size_t at = 0; self && at < circular.size(); ++at) if (circular[at] == self) mark = "<ref *" + std::to_string(at + 1) + ">";
    return inspect_join(ctx, output, mark, label.empty() ? "{" : label + " {", "}", false, false, false, depth);
}
template <InspectRecord T> struct inspect_custom<T> : std::true_type { static std::string show(InspectContext& ctx, const T& value, int depth) { return inspect_object(ctx, value, depth); } };
// Lo que da it.next().
template <typename T> requires requires(const T& value) { value.done; value.value.isPresent(); } struct inspect_custom<T> : std::true_type {
    static std::string show(InspectContext& ctx, const T& value, int depth) { ctx.currentDepth = depth; return inspect_join(ctx, {"value: " + inspect_entry(ctx, value.value, depth + 1), std::string("done: ") + (value.done ? "true" : "false")}, "", "{", "}", false, false, false, depth); }
};
template <InspectInterface T> struct inspect_custom<T> : std::true_type {
    static std::string show(InspectContext& ctx, const T& value, int depth) {
        return std::visit([&](const auto& box) -> std::string { if constexpr (std::is_same_v<std::remove_cvref_t<decltype(box)>, std::monostate>) return "undefined"; else return inspect_value(ctx, box.get(), depth); }, value.data);
    }
};
// Una unión (string | number): su alternativa, con las comillas que le tocan dentro de otro valor.
template <typename T> concept InspectSum = !InspectRecord<T> && !InspectInterface<T> && requires(const T& value) { std::variant_size<std::remove_cvref_t<decltype(value.data)>>::value; };
template <InspectSum T> struct inspect_custom<T> : std::true_type {
    static std::string show(InspectContext& ctx, const T& value, int depth) { return std::visit([&](const auto& part) -> std::string { return inspect_value(ctx, part, depth); }, value.data); }
};
template <InspectShared T> struct inspect_custom<T> : std::true_type {
    static std::string show(InspectContext& ctx, const T& value, int depth) {
        if (!value) return "undefined";
        const void* object = static_cast<const void*>(value.get()); auto& seen = inspect_open;
        for (const void* open : seen.open) if (open == object) {
            std::size_t at = 0; while (at < seen.circular.size() && seen.circular[at] != object) ++at;
            if (at == seen.circular.size()) seen.circular.push_back(object);
            return "[Circular *" + std::to_string(at + 1) + "]";
        }
        seen.open.push_back(object); seen.current = object; std::string text = inspect_value(ctx, *value, depth); seen.current = nullptr; seen.open.pop_back();
        for (std::size_t at = 0; at < seen.circular.size(); ++at) if (seen.circular[at] == object && !text.starts_with("<ref *" + std::to_string(at + 1) + ">")) text = "<ref *" + std::to_string(at + 1) + "> " + text;
        if (seen.open.empty()) seen.circular.clear();
        return text;
    }
};

// Escribe un valor como lo mostraría JavaScript: true/false y números con
// js_number (#204, #208), contenedores como util.inspect (#214); el resto con
// su operator<<.
template <typename T>
inline void display(std::ostream& out, const T& value) {
    if constexpr (std::is_same_v<T, bool>) out << (value ? "true" : "false");
    else if constexpr (std::is_floating_point_v<T>) out << js_number(static_cast<double>(value));
    else if constexpr (InspectSum<T>) std::visit([&](const auto& part) { display(out, part); }, value.data);
    else if constexpr (inspect_custom<T>::value || inspect_container<T> || inspect_boxed_bool<T>::value) { InspectContext ctx; out << inspect_value(ctx, value, 0); }
    else if constexpr (inspect_optional<T>::value) { if (value.isPresent()) display(out, value.value()); else out << (value.isNull() ? "null" : "undefined"); }
    else if constexpr (requires { out << value; }) out << value;
    else out << "undefined"; // never: no llega a haber ninguno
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
