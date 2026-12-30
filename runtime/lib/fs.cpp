// Implementación de runtime/lib/fs.hpp y runtime/lib/fs_watch.hpp (#450). Con
// ETS_RUNTIME_PRECOMPILED la compila ets_file_sync.cpp; si no, la incluye cada cabecera.
#include "runtime/lib/fs.hpp"
#include <algorithm>
#include <chrono>
#include <filesystem>
#include <system_error>
namespace ets_fs_lib { namespace fsys = std::filesystem; }
namespace ets_fs_lib {
ETS_API ets::Result<std::string> readFileSync(const std::string& path) { return ::readFile(path); }
ETS_API ets::Result<bool> writeFileSync(const std::string& path, const std::string& data) { return ::writeFile(path, data); }
ETS_API ets::Result<bool> appendFileSync(const std::string& path, const std::string& data) { return ::appendFile(path, data); }
ETS_API ets::Result<bool> copyFileSync(const std::string& from, const std::string& to) { return ::copyFile(from, to); }
ETS_API ets::Result<bool> renameSync(const std::string& from, const std::string& to) { return ::moveFile(from, to); }
ETS_API ets::Result<bool> unlinkSync(const std::string& path) { return ::removeFile(path); }
ETS_API bool existsSync(const std::string& path) { if (path.find('\0') != std::string::npos) return false; std::error_code error; return fsys::exists(path, error); }
ETS_API ets::Task<ets::Result<std::string>> readFile(std::string path) { return ::readFileAsync(std::move(path)); }
ETS_API ets::Task<ets::Result<bool>> writeFile(std::string path, std::string data) { return ::writeFileAsync(std::move(path), std::move(data)); }
ETS_API ets::Task<ets::Result<bool>> appendFile(std::string path, std::string data) { return ::appendFileAsync(std::move(path), std::move(data)); }
ETS_API ets::Task<ets::Result<bool>> copyFile(std::string from, std::string to) { return ::copyFileAsync(std::move(from), std::move(to)); }
ETS_API ets::Task<ets::Result<bool>> rename(std::string from, std::string to) { return ::moveFileAsync(std::move(from), std::move(to)); }
ETS_API ets::Task<ets::Result<bool>> unlink(std::string path) { return ::removeFileAsync(std::move(path)); }
ETS_API std::string failure(const char* operation, const std::string& path, const std::error_code& error) {
    return std::string(operation) + " '" + path + "': " + error.message();
}
ETS_API ets::Result<bool> mkdirSync(const std::string& path, bool recursive) {
    if (path.find('\0') != std::string::npos) return ets::err<bool>("mkdir: la ruta contiene un carácter nulo");
    std::error_code error;
    if (recursive) fsys::create_directories(path, error);
    // Sin recursive, que ya exista es un error, como en Node (EEXIST). Lo dice el valor
    // devuelto, no `error`; así mkdir sirve de bloqueo entre procesos (#526).
    else if (!fsys::create_directory(path, error) && !error) error = std::make_error_code(std::errc::file_exists);
    if (error) return ets::err<bool>(failure("mkdir", path, error));
    return ets::ok(true);
}
ETS_API ets::Result<std::vector<std::string>> readdirSync(const std::string& path) {
    if (path.find('\0') != std::string::npos) return ets::err<std::vector<std::string>>("readdir: la ruta contiene un carácter nulo");
    std::error_code error; std::vector<std::string> names;
    for (fsys::directory_iterator it(path, error), end; !error && it != end; it.increment(error)) names.push_back(it->path().filename().string());
    if (error) return ets::err<std::vector<std::string>>(failure("readdir", path, error));
    std::sort(names.begin(), names.end());
    return ets::ok(std::move(names));
}
ETS_API ets::Result<bool> rmSync(const std::string& path, bool recursive) {
    if (path.find('\0') != std::string::npos) return ets::err<bool>("rm: la ruta contiene un carácter nulo");
    std::error_code error;
    if (recursive) fsys::remove_all(path, error); else fsys::remove(path, error);
    if (error) return ets::err<bool>(failure("rm", path, error));
    return ets::ok(true);
}
ETS_API std::vector<double> stat(const std::string& path) {
    if (path.find('\0') != std::string::npos) return {0, 0, 0};
    std::error_code error; const auto status = fsys::status(path, error);
    if (error || !fsys::exists(status)) return {0, 0, 0};
    const double kind = fsys::is_regular_file(status) ? 1 : fsys::is_directory(status) ? 2 : 3;
    std::error_code sizeError; const auto size = kind == 1 ? fsys::file_size(path, sizeError) : 0;
    std::error_code timeError; const auto written = fsys::last_write_time(path, timeError);
    double mtime = 0;
    if (!timeError) {
        const auto system = std::chrono::time_point_cast<std::chrono::milliseconds>(written - fsys::file_time_type::clock::now() + std::chrono::system_clock::now());
        mtime = static_cast<double>(system.time_since_epoch().count());
    }
    return {kind, sizeError ? 0.0 : static_cast<double>(size), mtime};
}
} // namespace ets_fs_lib
