// Implementación de runtime/lib/fs_watch.hpp (#450).
#include "runtime/lib/fs_watch.hpp"
#include <unordered_map>
namespace ets_fs_lib {
// Vigilancias activas de este hilo, por número.
inline std::unordered_map<double, ets::FsWatcher>& watchers() { static thread_local std::unordered_map<double, ets::FsWatcher> table; return table; }
inline double& lastWatcher() { static thread_local double last = 0; return last; }
}
namespace ets_fs_lib {
ETS_API bool watching(double id) {
    const auto found = watchers().find(id);
    return found != watchers().end() && found->second.valid();
}
ETS_API double watchStart(const std::string& path, std::function<void(std::string, double)> callback, bool recursive) {
    const auto watcher = ets::watchFs(path, [callback = std::move(callback)](ets::FsEvent event) {
        callback(event.path(), static_cast<double>(event.flags()));
    }, recursive);
    if (!watcher.valid()) return 0;
    lastWatcher() += 1;
    watchers()[lastWatcher()] = watcher;
    return lastWatcher();
}
ETS_API void watchStop(double id) {
    const auto found = watchers().find(id);
    if (found == watchers().end()) return;
    ets::unwatchFs(found->second);
    watchers().erase(found);
}
} // namespace ets_fs_lib
