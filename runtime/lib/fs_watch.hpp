// watchFs y unwatchFs de estatic:fs: cada vigilancia es un número (0 si falló).
#pragma once
#include "runtime/ets_api.hpp"
#include <functional>
#include <string>
#include "runtime/ets_fs_watcher.hpp"

namespace ets_fs_lib {

ETS_API bool watching(double id);
ETS_API double watchStart(const std::string& path, std::function<void(std::string, double)> callback, bool recursive);
ETS_API void watchStop(double id);
}  // namespace ets_fs_lib

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/lib/fs_watch.cpp"
#endif
