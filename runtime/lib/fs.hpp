// Soporte en C++ de estatic:fs (#292): reutiliza runtime/ets_file.hpp (lecturas
// y escrituras síncronas y async) y añade lo de directorios con std::filesystem.
#pragma once
#include "runtime/ets_api.hpp"
#include "runtime/ets_clock.hpp"
#include <string>
#include <system_error>
#include <vector>
#include "runtime/ets_file.hpp"

namespace ets_fs_lib {

ETS_API ets::Result<std::string> readFileSync(const std::string& path);
ETS_API ets::Result<bool> writeFileSync(const std::string& path, const std::string& data);
ETS_API ets::Result<bool> appendFileSync(const std::string& path, const std::string& data);
ETS_API ets::Result<bool> copyFileSync(const std::string& from, const std::string& to);
ETS_API ets::Result<bool> renameSync(const std::string& from, const std::string& to);
ETS_API ets::Result<bool> unlinkSync(const std::string& path);
// Como en Node: true también para directorios.
ETS_API bool existsSync(const std::string& path);

ETS_API ets::Task<ets::Result<std::string>> readFile(std::string path);
ETS_API ets::Task<ets::Result<bool>> writeFile(std::string path, std::string data);
ETS_API ets::Task<ets::Result<bool>> appendFile(std::string path, std::string data);
ETS_API ets::Task<ets::Result<bool>> copyFile(std::string from, std::string to);
ETS_API ets::Task<ets::Result<bool>> rename(std::string from, std::string to);
ETS_API ets::Task<ets::Result<bool>> unlink(std::string path);

ETS_API std::string failure(const char* operation, const std::string& path, const std::error_code& error);
ETS_API ets::Result<bool> mkdirSync(const std::string& path, bool recursive);
ETS_API ets::Result<std::vector<std::string>> readdirSync(const std::string& path);
ETS_API ets::Result<bool> rmSync(const std::string& path, bool recursive);
// statSync: [tipo (0 no existe, 1 fichero, 2 directorio, 3 otro), tamaño, mtime en ms].
ETS_API std::vector<double> stat(const std::string& path);
}  // namespace ets_fs_lib

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/lib/fs.cpp"
#endif
