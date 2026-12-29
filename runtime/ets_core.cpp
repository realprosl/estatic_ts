// Implementación de runtime/ets_core.hpp (#377). Con ETS_RUNTIME_PRECOMPILED se compila
// aparte; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/ets_core.hpp"
#include <cstddef>
#include <cstdlib>
#include <filesystem>
#include <sstream>
#include <string>
#include <type_traits>
#include <variant>
#include <vector>
#include "ets_string.hpp"  // para string_size y detail::append_to (usados por ets::concat)

ETS_API bool ensureParentDirectory(const std::string& path, std::string& error) noexcept {
    std::error_code status;
    const auto parent = std::filesystem::path(path).parent_path();
    if (!parent.empty()) std::filesystem::create_directories(parent, status);
    if (status) { error = "No se puede crear el directorio de salida: " + status.message(); return false; }
    return true;
}
namespace ets {

ETS_API std::vector<std::string> processArgv() {
    std::vector<std::string> result;
    if (ets_argc <= 0 || ets_argv == nullptr) return result;
    std::error_code error;
    auto program = std::filesystem::absolute(ets_argv[0], error);
    const std::string path = error ? std::string(ets_argv[0]) : program.lexically_normal().string();
    result.reserve(static_cast<std::size_t>(ets_argc) + 1);
    result.push_back(path);
    result.push_back(path);
    for (int index = 1; index < ets_argc; ++index) result.emplace_back(ets_argv[index]);
    return result;
}
} // namespace ets

// Movido de la cabecera (#450).
ETS_API int ets_run_main(int (*program)()) {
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
ETS_API bool fail(const std::string& message, std::string& error) noexcept {
    error = message;
    return false;
}
ETS_API void clearError(std::string& error) noexcept { error.clear(); }
ETS_API bool hasError(const std::string& error) noexcept { return !error.empty(); }
ETS_API double argumentCount() { return static_cast<double>(ets_argc); }
namespace ets {
ETS_API double processArgc() { return ets_argc > 0 ? static_cast<double>(ets_argc) + 1 : 0; }
} // namespace ets
ETS_API std::string argument(double index) {
    const auto i = static_cast<int>(index);
    return i >= 0 && i < ets_argc ? std::string(ets_argv[i]) : std::string();
}
namespace ets::detail {
ETS_API size_t size_of_part(const std::string& s) noexcept { return s.size(); }
ETS_API size_t size_of_part(const char* s) noexcept { return std::char_traits<char>::length(s); }
ETS_API size_t size_of_part(double n) noexcept { return ets::string_size(n); }
ETS_API size_t size_of_part(float n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(int n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(long n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(long long n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(unsigned n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(unsigned long n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(unsigned long long n) noexcept { return ets::string_size(static_cast<double>(n)); }
ETS_API size_t size_of_part(bool b) noexcept { return b ? 4 : 5; }
} // namespace ets::detail

// La implementación de ets_string.hpp va en este objeto (#450): así la compilan
// también los compiladores que solo conocen la lista de fuentes de #377.
#if defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_string.cpp"
#define ETS_CORE_IMPL
#include "runtime/ets_ir.hpp"
namespace ets::ir {
template struct Slot<double>;
template struct Slot<bool>;
template struct Slot<std::string>;
template struct Slot<std::int64_t>;
template struct Slot<std::int32_t>;
} // namespace ets::ir
#endif
