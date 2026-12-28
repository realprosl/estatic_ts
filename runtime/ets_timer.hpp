// runtime/ets_timer.hpp — setTimeout / setInterval one-shot sobre libuv.
//
// V29.4: añade setTimeout(cb, ms) y setInterval(cb, ms) que envuelven
// uv_timer_t con UV_TIMER_ONE_SHOT o repetitivo. Es el equivalente
// de JavaScript setTimeout/setInterval pero en C++ sobre libuv.
//
// Diferencia con sleep():
//   - sleep() suspende la corutina actual (usa el event loop).
//   - setTimeout() lanza un callback DESPUES de N ms, sin suspender
//     a quien lo llama. La corutina sigue ejecutando.
//
// Uso:
//   auto t = ets::setTimeout([]{ printf("fires\n"); }, 200);
//   ...
//   ets::cancelTimer(t);
//
// El temporizador sigue en marcha hasta que termina o se cancela. Los callbacks
// se llaman desde el loop principal (no thread-safe).
//
// Compilacion: linka libuv (-luv). Sin flags extra.

#pragma once

#include "runtime/ets_api.hpp"

#include <cstdint>
#include <functional>
#include <memory>
#include <utility>


#include "runtime/ets_async.hpp"  // para defaultEventLoop

namespace ets {

// Referencia a un temporizador del bucle de eventos. Se copia libremente y no es
// su dueña: como en JavaScript, descartarla no lo cancela (cancelTimer sí), y
// deja de ser válida cuando el temporizador termina o se cancela.
class Timer {
public:
    Timer() = default;
    explicit Timer(std::weak_ptr<UserTimer> timer) : timer_(std::move(timer)) {}

    void reset() const {
        auto timer = timer_.lock();
        if (timer && !timer->closing) timer->loop->closeUserTimer(timer.get());
    }
    bool valid() const noexcept {
        auto timer = timer_.lock();
        return timer && !timer->closing;
    }
    void ref() const noexcept {
        auto timer = timer_.lock();
        if (timer && !timer->closing) timer->loop->refUserTimer(timer.get());
    }
    void unref() const noexcept {
        auto timer = timer_.lock();
        if (timer && !timer->closing) timer->loop->unrefUserTimer(timer.get());
    }
    bool hasRef() const noexcept {
        auto timer = timer_.lock();
        return timer && !timer->closing && timer->refed;
    }

private:
    std::weak_ptr<UserTimer> timer_;
};

namespace detail {
// Arranca un temporizador en el bucle por defecto (un Timer no válido si falla).
ETS_API Timer makeTimer(std::function<void()> cb, uint64_t ms, bool repeat);
}  // namespace detail

// setTimeout: ejecuta cb() una vez, después de timeoutMs milisegundos.
inline Timer setTimeout(std::function<void()> cb, uint64_t timeoutMs) {
    return detail::makeTimer(std::move(cb), timeoutMs, /*repeat=*/false);
}

// setInterval: ejecuta cb() cada intervalMs milisegundos hasta que se cancele.
inline Timer setInterval(std::function<void()> cb, uint64_t intervalMs) {
    return detail::makeTimer(std::move(cb), intervalMs, /*repeat=*/true);
}

// cancelTimer: idempotente; libera el callback cuando uv_close termina.
inline void cancelTimer(const Timer& t) { t.reset(); }

}  // namespace ets

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_timer.cpp"
#endif
