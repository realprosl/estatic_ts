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
#include <algorithm>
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

#include <pthread.h>
#include <uv.h>

#include "ets_async.hpp"
#include "ets_event_loop_libuv_api.hpp"

namespace ets::workers {

// Workers con ref() que mantienen vivo el bucle del hilo actual.
inline thread_local std::size_t referenced = 0;
// Workers que aún no han acabado (con o sin ref): su aviso despierta este bucle.
inline thread_local std::size_t alive = 0;
// Hay algo que puede despertar a este hilo desde fuera: no hay que girar esperando.
inline void updateExternalWake() { ets::defaultEventLoop.expectExternalWake(alive > 0 || ets::waitCheck != nullptr); }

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
    std::vector<std::coroutine_handle<>> waiters;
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
    int requestedCode = 0;
    std::function<void()> onFinish;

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
        --alive; updateExternalWake();
        exited = true;
        exitCode = code;
        { std::lock_guard lock(mutex); toParent = nullptr; inbox.clear(); }
        auto listeners = std::move(onExit);
        auto waiting = std::move(waiters);
        onExit.clear(); waiters.clear();
        onOnline = nullptr; onMessage = nullptr; onError = nullptr;  // rompe ciclos
        for (auto& listener : listeners) listener(code);
        for (auto coroutine : waiting) ets::defaultEventLoop.post(coroutine);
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
    // Lo último que hace el hilo si acaba por sí solo o con terminate().
    void onFinish(std::function<void()> callback) { channel_.onFinish = std::move(callback); }
    void close() { channel_.portClosed = true; channel_.onParentMessage = nullptr; }
    // Fallo controlado: el padre recibe `error` y después `exit` con código 1.
    void fail(const std::string& message) {
        if (channel_.failed) return;
        channel_.failed = true;
        channel_.emit({Channel<ToWorker, ToParent>::Event::error, std::nullopt, message, 0});
    }
    // Una vuelta del bucle con su reparto de mensajes; false si hay que acabar.
    bool step();
    // Acaba el hilo aquí mismo (process.exit dentro de un worker).
    [[noreturn]] void exit(int code);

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
        ++alive; updateExternalWake();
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
    struct WorkerExitSignal {};
    struct Exited {
        std::shared_ptr<State> state;
        std::coroutine_handle<> registered{};
        bool await_ready() const noexcept { return state->exited; }
        void await_suspend(std::coroutine_handle<> handle) { registered = handle; state->waiters.push_back(handle); }
        double await_resume() noexcept { registered = nullptr; return state->exitCode; }
        ~Exited() {
            if (registered && state && !state->exited) {
                auto& w = state->waiters;
                w.erase(std::remove(w.begin(), w.end(), registered), w.end());
            }
        }
    };
    static ets::Task<double> stop(std::shared_ptr<State> state) {
        if (!state->exited) {
            state->terminating = true;
            state->reference(true);
            std::lock_guard lock(state->mutex);
            if (state->toWorker) uv_async_send(state->toWorker);
        }
        co_return co_await Exited{state};
    }

    // Reparte un mensaje pendiente; false si no había o nadie escucha.
    static bool dispatch(State& state) {
        std::optional<ToWorker> value;
        if (!state.onParentMessage) return false;
        {
            std::lock_guard lock(state.mutex);
            if (state.inbox.empty()) return false;
            value.emplace(std::move(state.inbox.front())); state.inbox.pop_front();
        }
        auto call = state.onParentMessage;
        call(std::move(*value));
        return true;
    }
    // Deja de escuchar, suelta lo pendiente y avisa al padre, que unirá el hilo.
    static void leave(State& state) {
        const int code = state.requestedCode != 0 ? state.requestedCode : state.terminating || state.failed ? 1 : 0;
        { std::lock_guard lock(state.mutex); state.toWorker = nullptr; }
        ets::waitCheck = nullptr; updateExternalWake();
        state.onParentMessage = nullptr;
        state.onFinish = nullptr;
        uv_close(reinterpret_cast<uv_handle_t*>(&state.workerHandle), nullptr);
        ets::defaultEventLoop.abandon();
        state.emit({State::Event::exit, std::nullopt, {}, code});
    }
    static inline thread_local State* current = nullptr;
    static inline thread_local bool dispatching = false;
    // Dentro de una espera de nivel superior (syncWait): mensajes y terminate().
    static void check() {
        State& state = *current;
        if (state.terminating || state.failed) {
#if defined(ETS_EXCEPTIONS)
            throw WorkerExitSignal{};
#else
            // Sin excepciones no se puede deshacer la pila: el hilo acaba aquí.
            leave(state); pthread_exit(nullptr);
#endif
        }
        deliverAll(state);
    }
    static void deliverAll(State& state) {
        if (dispatching) return;
        dispatching = true; while (!state.terminating && !state.failed && dispatch(state)) {} dispatching = false;
    }

    static void run(void* argument) {
        std::unique_ptr<Start> start(static_cast<Start*>(argument));
        // El padre no suelta el estado hasta unir este hilo.
        State& state = *start->state; Entry entry = std::move(start->entry); start.reset();
        uv_loop_t* loop = ets::defaultEventLoop.raw_loop();
        if (uv_async_init(loop, &state.workerHandle, [](uv_async_t*) {}) != 0) std::abort();
        { std::lock_guard lock(state.mutex); state.toWorker = &state.workerHandle; }
        state.emit({State::Event::online, std::nullopt, {}, 0});
        ParentPort<ToWorker, ToParent> port(state);
        current = &state; ets::waitCheck = &check; updateExternalWake();
#if defined(ETS_EXCEPTIONS)
        try {
            if (!state.terminating) entry(port);
            while (!state.terminating && !state.failed) {
                if (dispatch(state)) {
                    if (ets::defaultEventLoop.hasPendingWork()) ets::defaultEventLoop.runOne();
                    continue;
                }
                const bool listening = state.onParentMessage && !state.portClosed;
                if (!listening && referenced == 0 && !ets::defaultEventLoop.hasPendingWork()) break;
                // Bloquea hasta un aviso o un temporizador; runOne reanuda lo listo.
                ets::defaultEventLoop.runOne();
            }
            if (state.onFinish && !state.terminating && !state.failed) { auto finish = std::move(state.onFinish); finish(); }
        } catch (const WorkerExitSignal&) {
            // Salida cooperativa: toda la pila C++ del worker se ha destruido limpiamente.
        }
#else
        if (!state.terminating) entry(port);
        while (!state.terminating && !state.failed) {
            if (dispatch(state)) {
                if (ets::defaultEventLoop.hasPendingWork()) ets::defaultEventLoop.runOne();
                continue;
            }
            const bool listening = state.onParentMessage && !state.portClosed;
            if (!listening && referenced == 0 && !ets::defaultEventLoop.hasPendingWork()) break;
            // Bloquea hasta un aviso o un temporizador; runOne reanuda lo listo.
            ets::defaultEventLoop.runOne();
        }
        if (state.onFinish) { auto finish = std::move(state.onFinish); finish(); }
#endif
        leave(state);
    }

    friend class ParentPort<ToWorker, ToParent>;
    std::shared_ptr<State> state_;
};
template <class ToWorker, class ToParent>
bool ParentPort<ToWorker, ToParent>::step() {
    if (channel_.terminating || channel_.failed) return false;
    ets::defaultEventLoop.runOne(); Worker<ToWorker, ToParent>::deliverAll(channel_);
    return !channel_.terminating && !channel_.failed;
}
template <class ToWorker, class ToParent>
void ParentPort<ToWorker, ToParent>::exit(int code) {
    channel_.requestedCode = code;
    channel_.terminating = true;
#if defined(ETS_EXCEPTIONS)
    throw typename Worker<ToWorker, ToParent>::WorkerExitSignal{};
#else
    Worker<ToWorker, ToParent>::leave(channel_); pthread_exit(nullptr);
#endif
}

// Atiende el bucle del hilo actual mientras queden workers referenciados o
// trabajo pendiente.
inline void runUntilIdle() {
    while (referenced > 0 || ets::defaultEventLoop.hasPendingWork()) ets::defaultEventLoop.runOne();
    ets::defaultEventLoop.runOne();
}

}  // namespace ets::workers
#endif
