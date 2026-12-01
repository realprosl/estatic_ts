// runtime/ets_fs_watcher.hpp — vigilar ficheros y directorios sobre libuv
// (inotify en Linux, FSEvents en macOS). Lo usa estatic:fs (runtime/lib/fs_watch.hpp).
//
//   auto watcher = ets::watchFs("/tmp/dir", [](ets::FsEvent event) { ... });
//   ets::unwatchFs(watcher);
//
// Los callbacks se llaman desde el bucle de eventos. El programa sigue vivo
// mientras haya vigilancias. Enlaza libuv.
#pragma once

#include <functional>
#include <memory>
#include <string>
#include <utility>

#include <uv.h>

#include "runtime/ets_async.hpp"  // para defaultEventLoop

namespace ets {

// `path` es relativo al directorio vigilado; `flags`, una OR de UV_RENAME (1) y
// UV_CHANGE (2).
struct FsEvent {
    std::string path_;
    int flags_ = 0;
    const std::string& path() const noexcept { return path_; }
    int flags() const noexcept { return flags_; }
};

// Referencia a una vigilancia del bucle: se copia libremente y descartarla no la
// cancela (unwatchFs sí).
class FsWatcher {
public:
    FsWatcher() = default;
    explicit FsWatcher(std::weak_ptr<UserWatch> watch) : watch_(std::move(watch)) {}

    void reset() const {
        auto watch = watch_.lock();
        if (watch && !watch->closing) watch->loop->closeUserWatch(watch.get());
    }
    bool valid() const noexcept {
        auto watch = watch_.lock();
        return watch && !watch->closing;
    }

private:
    std::weak_ptr<UserWatch> watch_;
};

// Vigila `path` (fichero o directorio); con `recursive`, también los
// subdirectorios. Si no se puede, el FsWatcher no es válido.
inline FsWatcher watchFs(const std::string& path, std::function<void(FsEvent)> callback, bool recursive = false) {
    return FsWatcher(defaultEventLoop.startUserWatch(path,
        [callback = std::move(callback)](const std::string& name, int flags) { callback(FsEvent{name, flags}); }, recursive));
}

// Idempotente; libera el callback cuando uv_close termina.
inline void unwatchFs(const FsWatcher& watcher) { watcher.reset(); }

}  // namespace ets
