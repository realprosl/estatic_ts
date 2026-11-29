#pragma once

#include "runtime/ets_api.hpp"

// V16: runtime mínimo que SIEMPRE se incluye. Define:
//   - Variables globales `ets_argc`/`ets_argv` (entry points)
//   - Helpers de argumentos (argument, count)
//   - Exit code
//   - typeofOf<T>() para runtime type queries
//   - Helpers de error handling (fail, clearError, hasError)
//   - ensureParentDirectory (usado por ets_file)
//
// NO contiene nada de IO, ni collections, ni async. Esos viven en sus
// propios headers (ets_io.hpp, ets_collections.hpp, ets_async.hpp).

#include <cstddef>
#include <cstdlib>
#include <pthread.h>
#include <string>
#include <type_traits>
#include <variant>
#include <vector>

#include "ets_string.hpp"  // para string_size y detail::append_to (usados por ets::concat)

inline int ets_argc = 0;
inline char** ets_argv = nullptr;

// El programa corre en un hilo con 512 MiB de pila reservada (#430). La pila
// principal (8 MiB) no daba para la recursión del C++ generado: el parser de
// etsc reventaba con unos 90 paréntesis anidados (~87 KB de pila por nivel).
// La reserva es virtual: solo ocupa memoria la parte que se usa. Si el sistema
// no deja crear el hilo, el programa corre en el hilo principal.
inline int ets_run_main(int (*program)()) {
    pthread_attr_t attributes;
    if (pthread_attr_init(&attributes) != 0) return program();
    struct Call { int (*program)(); int status; } call{program, 0};
    pthread_t thread;
    const bool started = pthread_attr_setstacksize(&attributes, static_cast<std::size_t>(512) << 20) == 0
        && pthread_create(&thread, &attributes, [](void* data) -> void* { auto* c = static_cast<Call*>(data); c->status = c->program(); return nullptr; }, &call) == 0;
    pthread_attr_destroy(&attributes);
    if (!started) return program();
    pthread_join(thread, nullptr);
    return call.status;
}

// Forward declarations de las primitivas libres; permiten que los structs
// estilo Node (`ets_process`) las referencien sin importar el orden.
inline double argumentCount();
[[noreturn]] inline void exitProcess(double code) noexcept;

// La E/S de libuv (`ets_child_process.hpp`) registra aquí cómo salir sin
// volver a arrancar el bucle de eventos: si `process.stdin` u otro stream sigue
// leyendo, los destructores estáticos de `std::exit` esperarían otra lectura.
inline void (*ets_exit_now)(int code) noexcept = nullptr;

// `typeof T` estilo TypeScript. Vive en el namespace `ets::` para que el
// codegen pueda llamarlo como `ets::typeofOf<T>()` desde cualquier punto
// sin necesidad de un `using`.
namespace ets {
template <typename T>
inline std::string typeofOf() {
    using U = std::decay_t<T>;
    if constexpr (std::is_same_v<U, double>) return "number";
    else if constexpr (std::is_same_v<U, std::string>) return "string";
    else if constexpr (std::is_same_v<U, bool>) return "boolean";
    else if constexpr (std::is_same_v<U, void>) return "undefined";
    else return "object";
}
} // namespace ets

inline bool fail(const std::string& message, std::string& error) noexcept {
    error = message;
    return false;
}

inline void clearError(std::string& error) noexcept { error.clear(); }
inline bool hasError(const std::string& error) noexcept { return !error.empty(); }

ETS_API bool ensureParentDirectory(const std::string& path, std::string& error) noexcept;

inline double argumentCount() { return static_cast<double>(ets_argc); }

// `process.argv` y `process.argc` al estilo Node. Como en Node, argv[0] es el
// ejecutable y argv[1] el programa (aqui, el mismo binario compilado), asi que
// los argumentos del usuario empiezan en argv[2] y `process.argv.slice(2)`
// funciona igual. `process.argc` es una extension: `process.argv.length`.
namespace ets {
ETS_API std::vector<std::string> processArgv();
inline double processArgc() { return ets_argc > 0 ? static_cast<double>(ets_argc) + 1 : 0; }
} // namespace ets

[[noreturn]] inline void exitProcess(double code) noexcept {
    if (auto exitNow = ets_exit_now) { ets_exit_now = nullptr; exitNow(static_cast<int>(code)); }
    std::exit(static_cast<int>(code));
}

inline std::string argument(double index) {
    const auto i = static_cast<int>(index);
    return i >= 0 && i < ets_argc ? std::string(ets_argv[i]) : std::string();
}

// `ets::concat(parts...)`: concatena cualquier número de partes heterogéneas
// en un único `std::string`. Es una de las primitivas más usadas por el
// codegen (template literals, +, etc.) así que vive en el header base.
//
// Implementación optimizada (V30.1): pre-calcula el tamaño total con un
// fold expression sobre `size_of_part`, reserva el string final y luego
// concatena con append. Esto evita el `ostringstream` (que es ~10x más
// lento para strings) y los reallocations.
namespace ets {
namespace detail {
// Tamaño que ocupa una parte al concatenarse. Para `std::string` y
// `const char*` es el tamaño de la cadena; para números se delega a
// `ets::string_size` que devuelve el tamaño exacto sin alocar.
inline size_t size_of_part(const std::string& s) noexcept { return s.size(); }
inline size_t size_of_part(const char* s) noexcept { return std::char_traits<char>::length(s); }
inline size_t size_of_part(double n) noexcept { return ets::string_size(n); }
inline size_t size_of_part(float n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(int n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(long n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(long long n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(unsigned n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(unsigned long n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(unsigned long long n) noexcept { return ets::string_size(static_cast<double>(n)); }
inline size_t size_of_part(bool b) noexcept { return b ? 4 : 5; }  // "true" / "false"
}  // namespace detail

template <typename... Parts>
size_t concat_size(const Parts&... parts) {
    return (0 + ... + detail::size_of_part(parts));
}

template <typename... Parts>
std::string concat(const Parts&... parts) {
    // Pre-calcula el tamaño total y reserva de una vez.
    std::string out;
    out.reserve(concat_size(parts...));
    // Append usando fold expression. Cada parte tiene su propio
    // append_to(std::string&, T) que usa append o to_chars segun el tipo.
    (detail::append_to(out, parts), ...);
    return out;
}
}  // namespace ets

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_core.cpp"
#endif
