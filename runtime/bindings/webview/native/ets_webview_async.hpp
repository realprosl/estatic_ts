// Callbacks async: la respuesta llega cuando termina la promesa. Cabecera aparte
// para que solo los programas que la usan dependan del bucle de eventos (libuv).
#ifndef ESTATIC_WEBVIEW_ASYNC_HPP
#define ESTATIC_WEBVIEW_ASYNC_HPP
#include <chrono>
#include <coroutine>
#include <string>
#include <thread>
#include <utility>
#include "runtime/ets_runtime.hpp"
#include "runtime/ets_async.hpp"
#include "ets_webview.hpp"

namespace estatic_webview {
namespace async_detail {
// Una iteración sin bloquear: con algo ya encolado, runOne no espera.
inline void pump() {
    ets::defaultEventLoop.post(std::noop_coroutine());
    ets::defaultEventLoop.runOne();
}
// name y payload viven en el marco de esta corrutina hasta que el callback acaba.
template <class F> ets::Task<void> deliver(F* handler, std::string name, std::string payload, Reply reply, int* pending) {
    auto task = (*handler)(name, payload);
    const std::string text = co_await task;
    reply(text);
    --*pending;
}
}

template <class F> bool runAsync(F handler) {
    // Sin liberar a propósito: una tarea que no acabe al cerrar sigue usando el callback.
    F* kept = new F(std::move(handler));
    int* pending = new int(0);
    const bool ok = runWith([kept, pending](std::string name, std::string payload, Reply reply) {
        ++*pending;
        async_detail::deliver(kept, std::move(name), std::move(payload), std::move(reply), pending);
    }, [] { async_detail::pump(); });
    const auto limit = std::chrono::steady_clock::now() + std::chrono::seconds(5);
    while (*pending > 0 && std::chrono::steady_clock::now() < limit) {
        async_detail::pump();
        std::this_thread::sleep_for(std::chrono::milliseconds(2));
    }
    return ok;
}
}
#endif
