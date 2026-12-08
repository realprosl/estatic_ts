#pragma once

// Soporte de las librerías dinámicas de Estatic (etsc build --shared, ABI "ets-dl-1").
//
// Cada función marcada con @dlexport("nombre") sale como una función C:
//
//     int nombre(int argc, const char* const* argv, char** result, char** error);
//
// Los argumentos y el resultado viajan como texto: un string tal cual, un number en decimal,
// un boolean como "true" o "false". Devuelve 0 con el resultado en *result, o 1 con un mensaje
// en *error (también cuando la función devuelve un Result con error). Ambos textos los reserva
// la librería con malloc y se liberan con `void ets_dl_free(char*)`. Además la librería exporta
// `const char* ets_dl_exports(void)`: una línea "nombre(tipos):resultado" por función.
// Una lista (T[] de string, number o boolean) viaja como texto: por cada elemento, su longitud en bytes,
// ':' y el elemento ("2:ab3:cde"); una lista vacía es el texto vacío. Los textos no pueden llevar NUL.
// Los inicializadores de los módulos corren al cargar la librería.

#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <type_traits>
#include <vector>
#include "runtime/ets_ir.hpp"
#include "runtime/ets_result.hpp"

namespace ets_dl_detail {
inline char* copy(const std::string& text) {
    char* memory = static_cast<char*>(std::malloc(text.size() + 1));
    std::memcpy(memory, text.c_str(), text.size() + 1);
    return memory;
}
}  // namespace ets_dl_detail

inline int ets_dl_fail(char** error, const std::string& message) {
    if (error) *error = ets_dl_detail::copy(message);
    return 1;
}

// ── Texto -> argumento ────────────────────────────────────────────────────
inline bool ets_dl_arg(const char* text, std::string& out) {
    if (!text) return false;
    out = text;
    return true;
}
inline bool ets_dl_arg(const char* text, bool& out) {
    if (!text) return false;
    if (std::strcmp(text, "true") == 0) { out = true; return true; }
    if (std::strcmp(text, "false") == 0) { out = false; return true; }
    return false;
}
template <class T>
std::enable_if_t<std::is_floating_point_v<T>, bool> ets_dl_arg(const char* text, T& out) {
    if (!text || !*text) return false;
    char* end = nullptr;
    const double value = std::strtod(text, &end);
    if (*end != '\0') return false;
    out = static_cast<T>(value);
    return true;
}
template <class T>
std::enable_if_t<std::is_integral_v<T> && !std::is_same_v<T, bool>, bool> ets_dl_arg(const char* text, T& out) {
    if (!text || !*text) return false;
    errno = 0;
    char* end = nullptr;
    if constexpr (std::is_signed_v<T>) {
        const long long value = std::strtoll(text, &end, 10);
        if (*end != '\0' || errno != 0 || value != static_cast<long long>(static_cast<T>(value))) return false;
        out = static_cast<T>(value);
    } else {
        const unsigned long long value = std::strtoull(text, &end, 10);
        if (*end != '\0' || errno != 0 || text[0] == '-' || value != static_cast<unsigned long long>(static_cast<T>(value))) return false;
        out = static_cast<T>(value);
    }
    return true;
}

// boolean[] guarda ets::ir::Boolean (no vector<bool>).
inline bool ets_dl_arg(const char* text, ets::ir::Boolean& out) {
    bool value = false;
    if (!ets_dl_arg(text, value)) return false;
    out = ets::ir::Boolean(value);
    return true;
}
// Listas: "<bytes>:<elemento>" repetido.
template <class T>
bool ets_dl_arg(const char* text, std::vector<T>& out) {
    if (!text) return false;
    out.clear();
    const char* cursor = text;
    while (*cursor) {
        if (*cursor < '0' || *cursor > '9') return false;
        std::size_t length = 0;
        while (*cursor >= '0' && *cursor <= '9') { length = length * 10 + static_cast<std::size_t>(*cursor - '0'); ++cursor; if (length > (1u << 30)) return false; }
        if (*cursor != ':') return false;
        ++cursor;
        std::size_t available = 0;
        while (available < length && cursor[available]) ++available;
        if (available != length) return false;
        const std::string element(cursor, length);
        T value{};
        if (!ets_dl_arg(element.c_str(), value)) return false;
        out.push_back(std::move(value));
        cursor += length;
    }
    return true;
}

// ── Resultado -> texto ────────────────────────────────────────────────────
inline std::string ets_dl_text(const std::string& value) { return value; }
inline std::string ets_dl_text(bool value) { return value ? "true" : "false"; }
template <class T>
std::enable_if_t<std::is_arithmetic_v<T> && !std::is_same_v<T, bool>, std::string> ets_dl_text(T value) {
    if constexpr (std::is_floating_point_v<T>) {
        char buffer[40];
        const double number = static_cast<double>(value);
        if (number == static_cast<double>(static_cast<long long>(number)) && number > -1e15 && number < 1e15)
            std::snprintf(buffer, sizeof buffer, "%lld", static_cast<long long>(number));
        else
            std::snprintf(buffer, sizeof buffer, "%.17g", number);
        return buffer;
    } else {
        return std::to_string(value);
    }
}

inline std::string ets_dl_text(const ets::ir::Boolean& value) { return value.value ? "true" : "false"; }
template <class T>
std::string ets_dl_text(const std::vector<T>& values) {
    std::string out;
    for (const T& value : values) {
        const std::string element = ets_dl_text(value);
        out += std::to_string(element.size());
        out += ':';
        out += element;
    }
    return out;
}

template <class T>
int ets_dl_finish(T&& value, char** result, char** error) {
    using Plain = std::remove_cv_t<std::remove_reference_t<T>>;
    (void)error;
    if (result) *result = ets_dl_detail::copy(ets_dl_text(static_cast<const Plain&>(value)));
    return 0;
}
template <class T>
int ets_dl_finish(ets::Result<T, std::string>&& value, char** result, char** error) {
    if (!value.isOk()) return ets_dl_fail(error, value.error());
    return ets_dl_finish(value.value(), result, error);
}
template <class T>
int ets_dl_finish(ets::Result<T, std::string>& value, char** result, char** error) {
    if (!value.isOk()) return ets_dl_fail(error, value.error());
    return ets_dl_finish(value.value(), result, error);
}
