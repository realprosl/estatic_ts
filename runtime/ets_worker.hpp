#ifndef ETS_WORKER_HPP
#define ETS_WORKER_HPP
// ets_worker.hpp — motor de estatic:worker_threads (#445).
//
// Cada worker es un hilo con su propio bucle (ets::defaultEventLoop es
// thread_local). Los mensajes se copian a una cola protegida y se avisa al
// bucle destino con uv_async_send. Los callbacks se ejecutan siempre en el
// hilo propietario. ToWorker y ToParent deben ser tipos que se copian por
// valor (sin estado compartido entre hilos).
//
// terminate() es cooperativo: surte efecto cuando el worker vuelve al bucle
// (en el siguiente await). No interrumpe un bucle síncrono.
#include <atomic>
#include <coroutine>
#include <cstddef>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include <uv.h>

#include "ets_async.hpp"
#include "ets_event_loop_libuv_api.hpp"

namespace ets::workers {

// Workers con ref() que mantienen vivo el bucle del hilo actual.
inline thread_local std::size_t referenced = 0;

struct Options {
    std::size_t stackSizeMb = 0;  // 0: el de libuv
};

template <class ToWorker, class ToParent>
struct Channel {
    struct Event {
        enum Kind { online, message, error, exit } kind;
        std::optional<ToParent> value;
        std::string text;
        int code = 0;
    };

    std::mutex mutex;
    // Protegido por mutex.
    std::deque<ToWorker> inbox;
    std::deque<Event> outbox;
    uv_async_t* toWorker = nullptr;  // solo mientras el worker escucha
    uv_async_t* toParent = nullptr;
    std::atomic<bool> terminating{false};

    // Solo el hilo padre.
    std::function<void()> onOnline;
    std::function<void(ToParent)> onMessage;
    std::function<void(const std::string&)> onError;
    std::vector<std::function<void(int)>> onExit;
    std::vector<std::pair<std::coroutine_handle<>, double*>> waiters;
    uv_thread_t thread{};
    uv_async_t parentHandle{};
    std::shared_ptr<Channel> self;  // vivo hasta cerrar parentHandle
    bool exited = false;
    bool isReferenced = false;
    int exitCode = 0;

    // Solo el hilo del worker.
    std::function<void(ToWorker)> onParentMessage;
    uv_async_t workerHandle{};
    bool portClosed = false;
    bool failed = false;

    void emit(Event event) {
        std::lock_guard lock(mutex);
        outbox.push_back(std::move(event));
        if (toParent) uv_async_send(toParent);
    }
    void reference(bool wanted) {
        if (exited || wanted == isReferenced) return;
        isReferenced = wanted;
        auto* handle = reinterpret_cast<uv_handle_t*>(&parentHandle);
        if (wanted) { ++referenced; uv_ref(handle); }
        else { --referenced; uv_unref(handle); }
    }

    static void onParentWake(uv_async_t* handle) {
        const std::shared_ptr<Channel> channel = static_cast<Channel*>(handle->data)->self;
        if (channel) channel->deliver();
    }
    void deliver() {
        for (;;) {
            std::optional<Event> event;
            {
                std::lock_guard lock(mutex);
                if (outbox.empty()) return;
                event.emplace(std::move(outbox.front()));
                outbox.pop_front();
            }
            // El callback se copia: puede sustituirse a sí mismo.
            if (event->kind == Event::online) { auto call = onOnline; if (call) call(); }
            else if (event->kind == Event::message) { auto call = onMessage; if (call) call(std::move(*event->value)); }
            else if (event->kind == Event::error) { auto call = onError; if (call) call(event->text); }
            else { finish(event->code); return; }
        }
    }
    void finish(int code) {
        uv_thread_join(&thread);
        reference(false);
        exited = true;
        exitCode = code;
        { std::lock_guard lock(mutex); toParent = nullptr; inbox.clear(); }
        auto listeners = std::move(onExit);
        auto waiting = std::move(waiters);
        onExit.clear(); waiters.clear();
        onOnline = nullptr; onMessage = nullptr; onError = nullptr;  // rompe ciclos
        for (auto& listener : listeners) listener(code);
        for (auto& [coroutine, result] : waiting) { *result = code; ets::defaultEventLoop.post(coroutine); }
        // Quien espera se reanuda en la siguiente vuelta: se mantiene el bucle.
        uv_close(reinterpret_cast<uv_handle_t*>(&parentHandle), [](uv_handle_t* closed) {
            static_cast<Channel*>(closed->data)->self.reset();
        });
    }
};

// El extremo del worker (parentPort).
template <class ToWorker, class ToParent>
class ParentPort {
public:
    explicit ParentPort(Channel<ToWorker, ToParent>& channel) : channel_(channel) {}
    void postMessage(ToParent value) {
        if (channel_.terminating) return;
        channel_.emit({Channel<ToWorker, ToParent>::Event::message, std::move(value), {}, 0});
    }
    // Escuchar mantiene vivo al worker hasta close() o terminate().
    void onMessage(std::function<void(ToWorker)> listener) {
        channel_.onParentMessage = std::move(listener);
        channel_.portClosed = false;
        uv_async_send(&channel_.workerHandle);
    }
    void close() { channel_.portClosed = true; channel_.onParentMessage = nullptr; }
    // Fallo controlado: el padre recibe `error` y después `exit` con código 1.
    void fail(const std::string& message) {
        if (channel_.failed) return;
        channel_.failed = true;
        channel_.emit({Channel<ToWorker, ToParent>::Event::error, std::nullopt, message, 0});
    }

private:
    Channel<ToWorker, ToParent>& channel_;
};

// El extremo del padre. Copiarlo copia la referencia al mismo worker. Todos sus
// métodos se llaman desde el hilo que lo creó.
template <class ToWorker, class ToParent>
class Worker {
    using State = Channel<ToWorker, ToParent>;
public:
    using Entry = std::function<void(ParentPort<ToWorker, ToParent>&)>;

    explicit Worker(Entry entry, Options options = {}) : state_(std::make_shared<State>()) {
        State* state = state_.get();
        if (uv_async_init(ets::defaultEventLoop.raw_loop(), &state->parentHandle, State::onParentWake) != 0) std::abort();
        state->parentHandle.data = state;
        state->toParent = &state->parentHandle;
        state->self = state_;
        state->isReferenced = true;
        ++referenced;
        auto* start = new Start{state_, std::move(entry)};
        uv_thread_options_t settings{};
        if (options.stackSizeMb != 0) {
            settings.flags = UV_THREAD_HAS_STACK_SIZE;
            settings.stack_size = options.stackSizeMb * 1024 * 1024;
        }
        const int status = uv_thread_create_ex(&state->thread, &settings, run, start);
        if (status != 0) {
            delete start;
            // Sin hilo que unir: se une uno vacío para seguir el camino normal.
            if (uv_thread_create(&state->thread, [](void*) {}, nullptr) != 0) std::abort();
            state->emit({State::Event::error, std::nullopt, std::string("No se pudo crear el worker: ") + uv_strerror(status), 0});
            state->emit({State::Event::exit, std::nullopt, {}, 1});
        }
    }

    void postMessage(ToWorker value) {
        std::lock_guard lock(state_->mutex);
        if (state_->exited) return;
        state_->inbox.push_back(std::move(value));
        if (state_->toWorker) uv_async_send(state_->toWorker);
    }
    void onOnline(std::function<void()> listener) { if (!state_->exited) state_->onOnline = std::move(listener); }
    void onMessage(std::function<void(ToParent)> listener) { if (!state_->exited) state_->onMessage = std::move(listener); }
    void onError(std::function<void(const std::string&)> listener) { if (!state_->exited) state_->onError = std::move(listener); }
    void onExit(std::function<void(int)> listener) { if (!state_->exited) state_->onExit.push_back(std::move(listener)); }
    void ref() { state_->reference(true); }
    void unref() { state_->reference(false); }

    // Resuelve con el código de salida (1 si se terminó desde fuera).
    ets::Task<double> terminate() { return stop(state_); }

private:
    struct Start { std::shared_ptr<State> state; Entry entry; };
    struct Exited {
        State* state;
        double result = 0;
        bool await_ready() const noexcept { return state->exited; }
        void await_suspend(std::coroutine_handle<> handle) { state->waiters.push_back({handle, &result}); }
        double await_resume() const noexcept { return state->exited ? state->exitCode : result; }
    };
    static ets::Task<double> stop(std::shared_ptr<State> state) {
        if (!state->exited) {
            state->terminating = true;
            state->reference(true);
            std::lock_guard lock(state->mutex);
            if (state->toWorker) uv_async_send(state->toWorker);
        }
        co_return co_await Exited{state.get()};
    }

    static void run(void* argument) {
        const std::unique_ptr<Start> start(static_cast<Start*>(argument));
        State& state = *start->state;
        uv_loop_t* loop = ets::defaultEventLoop.raw_loop();
        if (uv_async_init(loop, &state.workerHandle, [](uv_async_t*) {}) != 0) std::abort();
        { std::lock_guard lock(state.mutex); state.toWorker = &state.workerHandle; }
        state.emit({State::Event::online, std::nullopt, {}, 0});
        ParentPort<ToWorker, ToParent> port(state);
        if (!state.terminating) start->entry(port);
        while (!state.terminating && !state.failed) {
            std::optional<ToWorker> value;
            if (state.onParentMessage) {
                std::lock_guard lock(state.mutex);
                if (!state.inbox.empty()) { value.emplace(std::move(state.inbox.front())); state.inbox.pop_front(); }
            }
            if (value) {
                auto call = state.onParentMessage;
                call(std::move(*value));
                if (ets::defaultEventLoop.hasPendingWork()) ets::defaultEventLoop.runOne();
                continue;
            }
            const bool listening = state.onParentMessage && !state.portClosed;
            if (!listening && referenced == 0 && !ets::defaultEventLoop.hasPendingWork()) break;
            // Bloquea hasta un aviso o un temporizador; runOne reanuda lo listo.
            uv_run(loop, UV_RUN_ONCE);
            if (!state.terminating) ets::defaultEventLoop.runOne();
        }
        const int code = state.terminating || state.failed ? 1 : 0;
        { std::lock_guard lock(state.mutex); state.toWorker = nullptr; }
        state.onParentMessage = nullptr;
        uv_close(reinterpret_cast<uv_handle_t*>(&state.workerHandle), nullptr);
        ets::defaultEventLoop.abandon();
        state.emit({State::Event::exit, std::nullopt, {}, code});
    }

    std::shared_ptr<State> state_;
};

// Atiende el bucle del hilo actual mientras queden workers referenciados o
// trabajo pendiente.
inline void runUntilIdle() {
    while (referenced > 0 || ets::defaultEventLoop.hasPendingWork()) {
        ets::defaultEventLoop.runOne();
        if (referenced == 0 && !ets::defaultEventLoop.hasPendingWork()) break;
        uv_run(ets::defaultEventLoop.raw_loop(), UV_RUN_ONCE);
    }
    ets::defaultEventLoop.runOne();
}

}  // namespace ets::workers
#endif
