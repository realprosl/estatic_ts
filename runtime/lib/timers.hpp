// runtime/lib/timers.hpp — Timers y cola de microtareas (queueMicrotask) sobre libuv.
#pragma once

#include <coroutine>
#include <functional>
#include <utility>

#include "runtime/ets_async.hpp"
#include "runtime/ets_timer.hpp"

namespace ets_timers_lib {

struct MicrotaskAwaiter {
    bool await_ready() const noexcept { return false; }
    void await_suspend(std::coroutine_handle<> handle) const {
        ets::defaultEventLoop.resumeLater(handle);
    }
    void await_resume() const noexcept {}
};

inline ets::Task<void> yieldMicrotask() {
    co_await MicrotaskAwaiter{};
}

inline void queueMicrotask(std::function<void()> callback) {
    ets::defaultEventLoop.queueMicrotask(std::move(callback));
}

inline void refTimer(const ets::Timer& timer) noexcept { timer.ref(); }
inline void unrefTimer(const ets::Timer& timer) noexcept { timer.unref(); }
inline bool hasRefTimer(const ets::Timer& timer) noexcept { return timer.hasRef(); }

}  // namespace ets_timers_lib
