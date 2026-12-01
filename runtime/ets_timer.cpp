// Implementación de runtime/ets_timer.hpp (#377). Con ETS_RUNTIME_PRECOMPILED se compila
// aparte; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/ets_timer.hpp"
#include <cstdint>
#include <functional>
#include <utility>
#include "runtime/ets_async.hpp"  // para defaultEventLoop
namespace ets::detail {

ETS_API Timer makeTimer(std::function<void()> cb, uint64_t ms, bool repeat) {
    return Timer(defaultEventLoop.startUserTimer(std::move(cb), ms, repeat));
}
} // namespace ets::detail
