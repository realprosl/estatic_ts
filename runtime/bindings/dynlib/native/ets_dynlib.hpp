// Cargador de librerías dinámicas de Estatic (estatic:dynlib). Abre con dlopen una
// librería creada con `etsc build --shared` (ABI "ets-dl-1", ver runtime/ets_dl_export.hpp)
// y llama a sus funciones @dlexport pasando los argumentos como texto.
#pragma once
#include <dlfcn.h>
#include <string>
#include <vector>
#include "runtime/ets_result.hpp"

namespace estatic_dynlib {

using FreeFn = void (*)(char*);
using ExportsFn = const char* (*)();
using CallFn = int (*)(int, const char* const*, char**, char**);

struct Library {
    void* handle = nullptr;
    FreeFn release = nullptr;
    ExportsFn exports = nullptr;
};

inline std::vector<Library>& table() {
    static std::vector<Library> libraries;  // el handle es índice + 1; 0 nunca es válido
    return libraries;
}

inline Library* find(double handle) {
    const long index = static_cast<long>(handle) - 1;
    if (index < 0 || static_cast<size_t>(index) >= table().size()) return nullptr;
    Library& library = table()[static_cast<size_t>(index)];
    return library.handle ? &library : nullptr;
}

// Abre la librería y devuelve su handle (>= 1).
inline ets::Result<double, std::string> open(const std::string& path) {
    void* handle = dlopen(path.c_str(), RTLD_NOW | RTLD_LOCAL);
    if (!handle) return ets::Result<double, std::string>::failure(std::string("dlopen: ") + dlerror());
    Library library;
    library.handle = handle;
    library.release = reinterpret_cast<FreeFn>(dlsym(handle, "ets_dl_free"));
    library.exports = reinterpret_cast<ExportsFn>(dlsym(handle, "ets_dl_exports"));
    if (!library.release || !library.exports) {
        dlclose(handle);
        return ets::Result<double, std::string>::failure(path + ": no es una librería de Estatic (compílala con etsc build --shared)");
    }
    table().push_back(library);
    return ets::Result<double, std::string>::success(static_cast<double>(table().size()));
}

inline bool close(double handle) {
    Library* library = find(handle);
    if (!library) return false;
    dlclose(library->handle);
    *library = Library{};
    return true;
}

// Una línea "nombre(tipos):resultado" por función exportada.
inline std::string exports(double handle) {
    Library* library = find(handle);
    return library ? std::string(library->exports()) : std::string();
}

inline ets::Result<std::string, std::string> call(double handle, const std::string& name, const std::vector<std::string>& args) {
    using R = ets::Result<std::string, std::string>;
    Library* library = find(handle);
    if (!library) return R::failure("handle de librería no válido");
    void* symbol = dlsym(library->handle, name.c_str());
    if (!symbol) return R::failure("la librería no exporta " + name);
    std::vector<const char*> argv;
    argv.reserve(args.size());
    for (const std::string& arg : args) argv.push_back(arg.c_str());
    char* result = nullptr;
    char* error = nullptr;
    const int status = reinterpret_cast<CallFn>(symbol)(static_cast<int>(argv.size()), argv.data(), &result, &error);
    if (status != 0) {
        std::string message = error ? error : (name + " falló");
        if (error) library->release(error);
        return R::failure(std::move(message));
    }
    std::string text = result ? result : "";
    if (result) library->release(result);
    return R::success(std::move(text));
}

}  // namespace estatic_dynlib
