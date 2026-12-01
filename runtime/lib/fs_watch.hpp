// watchFs y unwatchFs de estatic:fs: cada vigilancia es un número (0 si falló).
#pragma once
#include <functional>
#include <string>
#include <unordered_map>
#include "runtime/ets_fs_watcher.hpp"

namespace ets_fs_lib {
inline thread_local std::unordered_map<double, ets::FsWatcher> watchers;
inline thread_local double lastWatcher = 0;

inline bool watching(double id) {
    const auto found = watchers.find(id);
    return found != watchers.end() && found->second.valid();
}
inline double watchStart(const std::string& path, std::function<void(std::string, double)> callback, bool recursive) {
    const auto watcher = ets::watchFs(path, [callback = std::move(callback)](ets::FsEvent event) {
        callback(event.path(), static_cast<double>(event.flags()));
    }, recursive);
    if (!watcher.valid()) return 0;
    lastWatcher += 1;
    watchers[lastWatcher] = watcher;
    return lastWatcher;
}
inline void watchStop(double id) {
    const auto found = watchers.find(id);
    if (found == watchers.end()) return;
    ets::unwatchFs(found->second);
    watchers.erase(found);
}
}  // namespace ets_fs_lib
