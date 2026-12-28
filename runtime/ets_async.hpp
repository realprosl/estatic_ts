#pragma once
#include "runtime/ets_core.hpp"
#include "runtime/ets_api.hpp"

#include <algorithm>
#include <atomic>
#include "runtime/ets_clock.hpp"
#include <coroutine>
#include <cstdlib>
#include <exception>
#include <fcntl.h>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <variant>
#include <vector>
#include <unistd.h>

// El EventLoop se selecciona via ets_event_loop.hpp. V29.3: libuv
// es el unico backend soportado (ver runtime/libuv/).
#include "ets_event_loop.hpp"

#include "runtime/ets_result.hpp"

namespace ets {

// CancellationToken, CancellationSource y WaitResult se declaran en
// ets_event_loop_iface.hpp y vienen incluidos vía ets_event_loop.hpp.

// Result<T, E>, ok() y err(): runtime/ets_result.hpp.

// La clase EventLoop es un alias de LibuvEventLoop. Se declara en
// runtime/ets_event_loop.hpp. La instancia thread_local defaultEventLoop
// tambien vive en ese header.

// Una por hilo. Con ETS_RUNTIME_PRECOMPILED se define una sola vez en ets_async.cpp (#450):
// como variable inline, cada unidad volvía a generar su construcción y destrucción.
#if defined(ETS_RUNTIME_PRECOMPILED)
extern thread_local EventLoop defaultEventLoop;
#else
inline thread_local EventLoop defaultEventLoop;
#endif

ETS_API CancellationSource createCancellation();
ETS_API CancellationToken cancellationToken(const CancellationSource& source);
ETS_API void cancel(const CancellationSource& source);
ETS_API bool isCancelled(const CancellationToken& token) noexcept;

// Pool de hilos para trabajo bloqueante (curl, etc.); vive en ets_async.cpp (#450).
ETS_API void blockingSubmit(std::function<void()> job);

template <typename T, typename Function>
class BlockingAwaiter {
public:
    explicit BlockingAwaiter(Function function) : function_(std::move(function)), state_(std::make_shared<State>()) {}
    bool await_ready() const noexcept { return false; }
    void await_suspend(std::coroutine_handle<> handle) {
        auto state = state_;
        auto function = std::move(function_);
        EventLoop* loop = &defaultEventLoop;
        loop->externalJob(1);
        blockingSubmit([state, function = std::move(function), loop, handle]() mutable {
            state->result.emplace(function());
            loop->post(handle);
            loop->externalJob(-1);
        });
    }
    T await_resume() noexcept { return std::move(*state_->result); }
private:
    struct State { std::optional<T> result; };
    Function function_;
    std::shared_ptr<State> state_;
};

template <typename Function>
auto runBlocking(Function function) {
    using T = decltype(function());
    return BlockingAwaiter<T, Function>{std::move(function)};
}

// Con --exceptions (#533) una tarea guarda lo que lanzó su cuerpo y lo relanza en quien la
// espera. Si nadie la espera, es un error sin capturar: std::terminate lo muestra y sale con 1.
#if defined(ETS_EXCEPTIONS)
#define ETS_MAY_THROW
#define ETS_LOOP_NOEXCEPT true
inline void endThread() { if (ets_thread_exiting && std::uncaught_exceptions() == 0) throw workers::WorkerExitSignal{}; }
struct TaskFailure {
    std::exception_ptr failure; bool handled = false; bool detached = false;
    void unhandled_exception() {
        // Un worker que acaba: la señal no sale de aquí (GCC destruye dos veces el marco si se lanza en el primer
        // tramo de la tarea). La repite quien recibe la tarea, en su propia pila: endThread().
        if (ets_thread_exiting) return;
        failure = std::current_exception(); if (detached && !handled) std::terminate();
    }
    void rethrow() { endThread(); handled = true; if (failure) std::rethrow_exception(failure); }
    void abandon() noexcept { if (failure && !handled) std::rethrow_exception(failure); }
};
#define ETS_TASK_FAILURE : PooledFrame, TaskFailure
#else
#define ETS_MAY_THROW noexcept
#define ETS_LOOP_NOEXCEPT false
#define ETS_TASK_FAILURE : PooledFrame
#endif

// Memoria de los marcos de corrutina. Cada llamada async crea uno y lo suelta enseguida: se guardan
// unos pocos por tamaño y por hilo, en vez de pasar por malloc cada vez.
class FramePool {
    static constexpr std::size_t step = 64, sizes = 16, kept = 64;
    struct Free { Free* next; };
    struct Lists { Free* head[sizes] = {}; std::size_t count[sizes] = {}; 
        // Al cerrar el hilo, lo que se suelte después va directo a operator delete.
        ~Lists() { for (std::size_t at = 0; at < sizes; ++at) { while (head[at]) ::operator delete(std::exchange(head[at], head[at]->next)); count[at] = kept; } }
    };
    static Lists& lists() { static thread_local Lists own; return own; }
public:
    static void* take(std::size_t size) {
        const std::size_t at = (size + step - 1) / step - 1;
        if (at >= sizes) return ::operator new(size);
        Lists& own = lists();
        if (Free* found = own.head[at]) { own.head[at] = found->next; --own.count[at]; return found; }
        return ::operator new((at + 1) * step);
    }
    static void give(void* frame, std::size_t size) noexcept {
        const std::size_t at = (size + step - 1) / step - 1;
        Lists& own = lists();
        if (at >= sizes || own.count[at] >= kept) { ::operator delete(frame); return; }
        own.head[at] = new (frame) Free{own.head[at]}; ++own.count[at];
    }
};
// Con AddressSanitizer no: así ve cada marco por separado.
#if defined(__SANITIZE_ADDRESS__)
struct PooledFrame {};
#else
struct PooledFrame {
    static void* operator new(std::size_t size) { return FramePool::take(size); }
    static void operator delete(void* frame, std::size_t size) noexcept { FramePool::give(frame, size); }
};
#endif

struct FinalAwaiter {
    bool await_ready() const noexcept { return false; }
    template <typename Promise>
    std::coroutine_handle<> await_suspend(std::coroutine_handle<Promise> current) const noexcept {
        const auto waiting = current.promise().continuation;
        if (waiting != std::noop_coroutine()) defaultEventLoop.resumeLater(waiting);
        return std::noop_coroutine();
    }
    void await_resume() const noexcept {}
};

template <typename T>
class [[nodiscard]] Task {
public:
    struct promise_type ETS_TASK_FAILURE {
        std::optional<T> value;
        std::coroutine_handle<> continuation = std::noop_coroutine();
        Task get_return_object() noexcept { return Task{handle_type::from_promise(*this)}; }
        // #365: como en JS, el cuerpo empieza al llamar y corre hasta su primer await.
        std::suspend_never initial_suspend() const noexcept { return {}; }
        FinalAwaiter final_suspend() const noexcept { return {}; }
        template <typename U> void return_value(U&& returned) ETS_MAY_THROW { value.emplace(std::forward<U>(returned)); }
#if !defined(ETS_EXCEPTIONS)
        [[noreturn]] void unhandled_exception() const noexcept { std::abort(); }
#endif
    };
    using handle_type = std::coroutine_handle<promise_type>;
    explicit Task(handle_type handle) noexcept : handle_(handle) {}
    Task(const Task&) = delete;
    Task& operator=(const Task&) = delete;
#if defined(ETS_EXCEPTIONS)
    Task(Task&& other) : handle_(other.handle_) { endThread(); other.handle_ = {}; }
#else
    Task(Task&& other) noexcept : handle_(std::exchange(other.handle_, {})) {}
#endif
    // #318: una tarea que nadie espera no se cancela (en JS una promesa sin
    // await sigue ejecutándose): el EventLoop se queda con el frame y lo termina
    // antes de salir (drainDetached).
    ~Task() {
        if (!handle_) return;
#if defined(ETS_EXCEPTIONS)
        if (handle_.done()) handle_.promise().abandon(); else handle_.promise().detached = true;
#endif
        if (handle_.done()) { handle_.destroy(); return; }
        defaultEventLoop.detach(std::exchange(handle_, {}));
    }
    // Aunque la tarea ya haya acabado, quien la espera sigue en el siguiente turno, como en JavaScript.
    bool await_ready() const noexcept { return !handle_; }
    // La tarea empezó al crearla (#365): esperar solo apunta quién la espera; la
    // reanudará su propio evento y, al terminar, FinalAwaiter salta a la espera.
    std::coroutine_handle<> await_suspend(std::coroutine_handle<> continuation) const noexcept {
        if (handle_.done()) defaultEventLoop.resumeLater(continuation); else handle_.promise().continuation = continuation;
        return std::noop_coroutine();
    }
#if defined(ETS_EXCEPTIONS)
    T await_resume() const { handle_.promise().rethrow(); return std::move(*handle_.promise().value); }
#else
    T await_resume() const noexcept { return std::move(*handle_.promise().value); }
#endif
    bool done() const noexcept { return !handle_ || handle_.done(); }
    void start() const noexcept {} // ya empezó al crearla (#365)
#if defined(ETS_EXCEPTIONS)
    // Otro se ocupa de su error (Promise.all, Promise.race…): no es un error sin capturar.
    void handled() const noexcept { if (handle_) handle_.promise().handled = true; }
    bool failed() const noexcept { return handle_ && handle_.done() && handle_.promise().failure; }
    // Se entrega al bucle de eventos: si acaba mal, ya nadie puede capturarlo.
    std::coroutine_handle<> release() noexcept { if (done() && handle_) handle_.promise().abandon(); if (handle_) handle_.promise().detached = true; return std::exchange(handle_, {}); }
#else
    std::coroutine_handle<> release() noexcept { return std::exchange(handle_, {}); }
#endif
private:
    handle_type handle_{};
};

template <>
class [[nodiscard]] Task<void> {
public:
    struct promise_type ETS_TASK_FAILURE {
        std::coroutine_handle<> continuation = std::noop_coroutine();
        Task get_return_object() noexcept { return Task{handle_type::from_promise(*this)}; }
        // #365: como en JS, el cuerpo empieza al llamar y corre hasta su primer await.
        std::suspend_never initial_suspend() const noexcept { return {}; }
        FinalAwaiter final_suspend() const noexcept { return {}; }
        void return_void() const noexcept {}
#if !defined(ETS_EXCEPTIONS)
        [[noreturn]] void unhandled_exception() const noexcept { std::abort(); }
#endif
    };
    using handle_type = std::coroutine_handle<promise_type>;
    explicit Task(handle_type handle) noexcept : handle_(handle) {}
    Task(const Task&) = delete;
    Task& operator=(const Task&) = delete;
#if defined(ETS_EXCEPTIONS)
    Task(Task&& other) : handle_(other.handle_) { endThread(); other.handle_ = {}; }
#else
    Task(Task&& other) noexcept : handle_(std::exchange(other.handle_, {})) {}
#endif
    // #318: una tarea que nadie espera no se cancela (en JS una promesa sin
    // await sigue ejecutándose): el EventLoop se queda con el frame y lo termina
    // antes de salir (drainDetached).
    ~Task() {
        if (!handle_) return;
#if defined(ETS_EXCEPTIONS)
        if (handle_.done()) handle_.promise().abandon(); else handle_.promise().detached = true;
#endif
        if (handle_.done()) { handle_.destroy(); return; }
        defaultEventLoop.detach(std::exchange(handle_, {}));
    }
    // Aunque la tarea ya haya acabado, quien la espera sigue en el siguiente turno, como en JavaScript.
    bool await_ready() const noexcept { return !handle_; }
    // La tarea empezó al crearla (#365): esperar solo apunta quién la espera; la
    // reanudará su propio evento y, al terminar, FinalAwaiter salta a la espera.
    std::coroutine_handle<> await_suspend(std::coroutine_handle<> continuation) const noexcept {
        if (handle_.done()) defaultEventLoop.resumeLater(continuation); else handle_.promise().continuation = continuation;
        return std::noop_coroutine();
    }
#if defined(ETS_EXCEPTIONS)
    void await_resume() const { if (handle_) handle_.promise().rethrow(); }
#else
    void await_resume() const noexcept {}
#endif
    bool done() const noexcept { return !handle_ || handle_.done(); }
    void start() const noexcept {} // ya empezó al crearla (#365)
#if defined(ETS_EXCEPTIONS)
    // Otro se ocupa de su error (Promise.all, Promise.race…): no es un error sin capturar.
    void handled() const noexcept { if (handle_) handle_.promise().handled = true; }
    bool failed() const noexcept { return handle_ && handle_.done() && handle_.promise().failure; }
    // Se entrega al bucle de eventos: si acaba mal, ya nadie puede capturarlo.
    std::coroutine_handle<> release() noexcept { if (done() && handle_) handle_.promise().abandon(); if (handle_) handle_.promise().detached = true; return std::exchange(handle_, {}); }
#else
    std::coroutine_handle<> release() noexcept { return std::exchange(handle_, {}); }
#endif
private:
    handle_type handle_{};
};

// Se espera una promesa que ya nadie puede resolver: como Node, avisa y sale con 13.
[[noreturn]] ETS_API void unsettledPromise();
// Una vuelta del bucle mientras se espera una tarea. En un worker (#445) también reparte
// sus mensajes y, si se pidió terminate(), acaba el hilo.
inline thread_local void (*waitCheck)() = nullptr;
// Lo que lance un callback del bucle (un temporizador, un oyente) no es de quien espera: sin
// capturar, como en Node.
// La salida de un worker desde un callback acaba aquí: waitCheck la repite en la pila de quien espera.
inline void loopTurn() noexcept(ETS_LOOP_NOEXCEPT) {
    if (defaultEventLoop.stalled()) unsettledPromise();
#if defined(ETS_EXCEPTIONS)
    try { defaultEventLoop.runOne(); } catch (const workers::WorkerExitSignal&) {}
#else
    defaultEventLoop.runOne();
#endif
}
inline void waitOne() { loopTurn(); if (waitCheck) waitCheck(); }
template <typename T>
T syncWait(Task<T>& task) { task.start(); while (!task.done()) waitOne(); return task.await_resume(); }
template <typename T>
T syncWait(Task<T>&& task) { task.start(); while (!task.done()) waitOne(); return task.await_resume(); }
template <typename T>
T syncWait(const Task<T>& task) { task.start(); while (!task.done()) waitOne(); return task.await_resume(); }
ETS_API void syncWait(Task<void>&& task);
ETS_API void syncWait(Task<void>& task);
ETS_API void syncWait(const Task<void>& task);

ETS_API void spawn(Task<void>&& task);

// `all(tasks...)`: espera a que todas las tareas terminen y devuelve un
// `std::vector<T>` con los resultados en el mismo orden. Se implementa
// como un awaiter que suspende hasta que la última tarea completa. Cada
// tarea se lanza al event loop con `spawn`-like (start) y se espera
// secuencialmente con `syncWait` (no paraleliza el orden, pero sí
// respeta el modelo secuencial del dialecto para los ejemplos).
template <typename T>
auto all(const std::vector<Task<T>>& tasks) {
    // Tareas sin valor: void[] no existe en C++, va un hueco por cada una.
    std::vector<std::conditional_t<std::is_void_v<T>, std::monostate, T>> results;
    results.reserve(tasks.size());
#if defined(ETS_EXCEPTIONS)
    // Como Promise.all: falla en cuanto falla una; los errores de las demás ya no cuentan.
    for (const auto& task : tasks) task.handled();
    for (bool pending = true; pending;) {
        pending = false;
        for (const auto& task : tasks) { if (task.failed()) (void)task.await_resume(); if (!task.done()) pending = true; }
        if (pending) waitOne();
    }
#endif
    for (const auto& task : tasks) if constexpr (std::is_void_v<T>) { syncWait(task); results.emplace_back(); } else results.push_back(syncWait(task));
    return results;
}

// `race(tasks...)`: espera a la primera tarea que complete y devuelve su
// resultado. El EventLoop toma ownership de los frames perdedores para que
// puedan terminar de forma segura; destruirlos al salir de `race` dejaria
// handles colgantes en timers, polls o trabajos bloqueantes. Para `Task<void>`
// se devuelve `void`. Sin throw (el dialecto no permite excepciones); un array
// vacio aborta.
template <typename T>
T race(std::vector<Task<T>>& tasks) {
    if (tasks.empty()) std::abort();
    for (auto& t : tasks) t.start();
#if defined(ETS_EXCEPTIONS)
    for (auto& t : tasks) t.handled();
#endif
    while (true) {
        for (std::size_t index = 0; index < tasks.size(); ++index) {
            if (!tasks[index].done()) continue;
            T result = tasks[index].await_resume();
            for (std::size_t loser = 0; loser < tasks.size(); ++loser) {
                if (loser == index) continue;
                auto handle = tasks[loser].release();
                if (handle) defaultEventLoop.detach(handle);
            }
            return result;
        }
        waitOne();
    }
}
template <>
inline void race<void>(std::vector<Task<void>>& tasks) {
    if (tasks.empty()) std::abort();
    for (auto& t : tasks) t.start();
#if defined(ETS_EXCEPTIONS)
    for (auto& t : tasks) t.handled();
#endif
    while (true) {
        for (std::size_t index = 0; index < tasks.size(); ++index) {
            if (!tasks[index].done()) continue;
            tasks[index].await_resume();
            for (std::size_t loser = 0; loser < tasks.size(); ++loser) {
                if (loser == index) continue;
                auto handle = tasks[loser].release();
                if (handle) defaultEventLoop.detach(handle);
            }
            return;
        }
        waitOne();
    }
}

template <typename T>
T race(std::vector<Task<T>>&& tasks) {
    return race<T>(tasks);
}

// new Promise((resolve, reject) => …). El estado lo comparten la tarea y las funciones
// resolve y reject; solo cuenta la primera llamada.
template <typename T>
struct PromiseState {
    using Value = std::conditional_t<std::is_void_v<T>, bool, T>;
    std::optional<Value> value; bool settled = false; std::coroutine_handle<> waiter; EventLoop* loop = &defaultEventLoop;
#if defined(ETS_EXCEPTIONS)
    std::exception_ptr failure;
    void reject(std::exception_ptr error) { if (settled) return; failure = std::move(error); finish(); }
#endif
    template <typename U> void resolve(U&& result) { if (settled) return; value.emplace(std::forward<U>(result)); finish(); }
    void finish() {
        settled = true; if (!waiter) return;
        auto handle = std::exchange(waiter, {}); loop->promiseWait(-1);
        // Sigue después del código que llama a resolve, no en medio.
        if (loop == &defaultEventLoop) loop->resumeLater(handle); else loop->post(handle);
    }
};
template <typename T>
struct PromiseAwaiter {
    std::shared_ptr<PromiseState<T>> state;
    explicit PromiseAwaiter(std::shared_ptr<PromiseState<T>> shared) : state(std::move(shared)) {}
    PromiseAwaiter(const PromiseAwaiter&) = delete;
    ~PromiseAwaiter() { if (state->waiter) { state->waiter = {}; state->loop->promiseWait(-1); } }
    bool await_ready() const noexcept { return state->settled; }
    void await_suspend(std::coroutine_handle<> handle) noexcept { state->waiter = handle; state->loop->promiseWait(1); }
    void await_resume() const noexcept {}
};
template <typename T>
Task<T> promise_task(std::shared_ptr<PromiseState<T>> state) {
    co_await PromiseAwaiter<T>{state};
#if defined(ETS_EXCEPTIONS)
    if (state->failure) std::rethrow_exception(state->failure);
#endif
    if constexpr (std::is_void_v<T>) co_return; else co_return std::move(*state->value);
}
struct SameError { template <typename E> const E& operator()(const E& error) const { return error; } };
template <typename T, typename Form = SameError, typename Function>
Task<T> new_promise(const Function& executor) {
    auto state = std::make_shared<PromiseState<T>>();
    auto resolve = [state] { if constexpr (std::is_void_v<T>) return [state] { state->resolve(true); }; else return [state](auto&& value) { state->resolve(std::forward<decltype(value)>(value)); }; }();
#if defined(ETS_EXCEPTIONS)
    auto reject = [state](const auto& error) { state->reject(std::make_exception_ptr(Form{}(error))); };
    try {
        if constexpr (std::is_invocable_v<const Function&, decltype(resolve), decltype(reject)>) executor(resolve, reject);
        else if constexpr (std::is_invocable_v<const Function&, decltype(resolve)>) executor(resolve);
        else executor();
    } catch (...) { if (ets_thread_exiting) throw; state->reject(std::current_exception()); }
#else
    if constexpr (std::is_invocable_v<const Function&, decltype(resolve)>) executor(resolve); else executor();
#endif
    return promise_task<T>(std::move(state));
}

struct SleepAwaiter {
    double milliseconds;
    bool await_ready() const noexcept;
    void await_suspend(std::coroutine_handle<> handle) const;
    void await_resume() const noexcept;
};

ETS_API Task<void> sleep(double milliseconds);

// V29.3: FdAwaiter / CancellableFdAwaiter (backend poll) eliminados.
// Solo existen UvFdAwaiter / UvCancellableFdAwaiter (backend libuv),
// declarados en runtime/ets_net_libuv_api.hpp y exportados por
// runtime/ets_net.hpp.

// V30.18: combinators async. `delay(ms)` es un alias de `sleep(ms)`.
// Lo expongo bajo `ets::` namespace para que el codegen pueda
// emitirlo como `::ets::delay(...)` (mismo patron que los demas
// combinators).
ETS_API Task<void> delay(double ms);
// Task que contiene el resultado de `all`/`race` respectivamente. Esto
// permite encadenarlos con `await` igual que cualquier otra Task. La
// Task resultante se puede usar tanto dentro de una funcion async
// (vía `co_await`) como en un top-level await (vía `ets::syncWait`).
template <typename T>
Task<std::vector<std::conditional_t<std::is_void_v<T>, std::monostate, T>>> task_all(std::vector<Task<T>> tasks) {
    co_return all(tasks);
}

template <typename T>
Task<T> task_race(std::vector<Task<T>> tasks) {
    co_return race(tasks);
}

// Promise.allSettled: sin excepciones todas las tareas acaban bien, así que
// cada resultado es un Result correcto (R es Result<T, Error>).
#if defined(ETS_EXCEPTIONS)
template <typename R, typename T>
R settle_result(const Task<T>& task) {
    try { return R::success(task.await_resume()); } catch (typename R::error_type& error) { return R::failure(std::move(error)); }
}
#endif
template <typename R, typename T>
Task<std::vector<R>> task_all_settled(std::vector<Task<T>> tasks) {
#if defined(ETS_EXCEPTIONS)
    std::vector<R> outcomes; outcomes.reserve(tasks.size());
    for (const auto& task : tasks) task.handled();
    for (const auto& task : tasks) {
        while (!task.done()) waitOne();
        outcomes.push_back(settle_result<R>(task));
    }
    co_return outcomes;
#else
    auto values = all(tasks);
    std::vector<R> settled; settled.reserve(values.size());
    for (auto& value : values) settled.push_back(R::success(std::move(value)));
    co_return settled;
#endif
}
#if defined(ETS_EXCEPTIONS)
// Promise.any: la primera que acaba bien; si fallan todas, lanza AggregateError (o el primer error en la sobrecarga de 1 arg).
template <typename T, typename MakeAggregate>
Task<T> task_any(std::vector<Task<T>> tasks, MakeAggregate makeAggregate) {
    if (tasks.empty()) { throw makeAggregate(); }
    for (const auto& task : tasks) task.handled();
    for (;; waitOne()) {
        bool pending = false;
        for (const auto& task : tasks) {
            if (!task.done()) pending = true;
            else if (!task.failed()) co_return task.await_resume();
        }
        if (!pending) { throw makeAggregate(); }
    }
}
template <typename T>
Task<T> task_any(std::vector<Task<T>> tasks) {
    if (tasks.empty()) std::abort();
    for (const auto& task : tasks) task.handled();
    for (;; waitOne()) {
        bool pending = false;
        for (const auto& task : tasks) {
            if (!task.done()) pending = true;
            else if (!task.failed()) co_return task.await_resume();
        }
        if (!pending) { if constexpr (std::is_void_v<T>) { tasks.front().await_resume(); co_return; } else co_return tasks.front().await_resume(); }
    }
}
// Llamar a una función async que puede lanzar desde código sin excepciones: su Result.
template <typename R, typename T>
Task<R> task_settle(Task<T> task) {
    task.handled();
    try {
        if constexpr (std::is_void_v<T>) { co_await task; co_return R::success(true); }
        else co_return R::success(co_await task);
    } catch (typename R::error_type& error) { co_return R::failure(std::move(error)); }
}
#endif

#if defined(ETS_EXCEPTIONS)
// Promise.reject(error): una Task que falla al esperarla. El co_return no se alcanza; la hace corrutina.
template <typename T, typename Form = SameError, typename E>
Task<T> task_reject(E error) {
    throw Form{}(error);
    if constexpr (std::is_void_v<T>) co_return;
    else co_return std::move(*static_cast<T*>(nullptr));
}
#endif

// p.then(f), p.catch(f) y p.finally(f). f se llama siempre después del código que está en marcha,
// aunque la promesa ya esté resuelta, y lo que devuelve, si es otra promesa, se espera.
template <typename V> struct IsTask : std::false_type {};
template <typename V> struct IsTask<Task<V>> : std::true_type {};
template <typename R, typename T, typename F>
Task<R> task_then(Task<T> task, F reaction) {
#if defined(ETS_EXCEPTIONS)
    task.handled();
#endif
    auto call = [&reaction](auto&&... value) -> decltype(auto) { if constexpr (std::is_invocable_v<F&, decltype(value)...>) return reaction(std::forward<decltype(value)>(value)...); else return reaction(); };
    if constexpr (std::is_void_v<T>) {
        co_await task;
        if constexpr (IsTask<decltype(call())>::value) { if constexpr (std::is_void_v<R>) co_await call(); else co_return co_await call(); }
        else if constexpr (std::is_void_v<R>) call(); else co_return R(call());
    } else {
        T value = co_await task;
        if constexpr (IsTask<decltype(call(std::move(value)))>::value) { if constexpr (std::is_void_v<R>) co_await call(std::move(value)); else co_return co_await call(std::move(value)); }
        else if constexpr (std::is_void_v<R>) (void)call(std::move(value)); else co_return R(call(std::move(value)));
    }
}
#if defined(ETS_EXCEPTIONS)
template <typename R, typename V>
R reaction_result(V&& value) { if constexpr (std::is_constructible_v<R, V&&> || std::is_convertible_v<V&&, R>) return R(std::forward<V>(value)); else return R::some(std::forward<V>(value)); }
template <typename R, typename E, typename T, typename F>
Task<R> task_catch(Task<T> task, F reaction) {
    task.handled(); std::exception_ptr failure;
    try { if constexpr (std::is_void_v<T>) { co_await task; co_return; } else co_return reaction_result<R>(co_await task); } catch (...) { if (ets_thread_exiting) throw; failure = std::current_exception(); }
    auto invoke = [&]() -> decltype(auto) {
        if constexpr (std::is_invocable_v<F&>) return reaction();
        else { try { std::rethrow_exception(failure); } catch (E& caught) { return reaction(caught); } }
    };
    using Returned = decltype(invoke());
    if constexpr (IsTask<Returned>::value) {
        using Value = decltype(std::declval<Returned>().await_resume());
        if constexpr (std::is_void_v<Value>) { co_await invoke(); if constexpr (std::is_void_v<R>) co_return; else co_return R{}; } else if constexpr (std::is_void_v<R>) (void)co_await invoke(); else co_return reaction_result<R>(co_await invoke());
    } else if constexpr (std::is_void_v<Returned>) { invoke(); if constexpr (std::is_void_v<R>) co_return; else co_return R{}; }
    else if constexpr (std::is_void_v<R>) (void)invoke(); else co_return reaction_result<R>(invoke());
}
#endif
template <typename T, typename F>
Task<T> task_finally(Task<T> task, F reaction) {
#if defined(ETS_EXCEPTIONS)
    task.handled(); std::exception_ptr failure;
    std::optional<std::conditional_t<std::is_void_v<T>, bool, T>> value;
    try { if constexpr (std::is_void_v<T>) co_await task; else value.emplace(co_await task); } catch (...) { if (ets_thread_exiting) throw; failure = std::current_exception(); }
    if constexpr (IsTask<decltype(reaction())>::value) (void)co_await reaction(); else (void)reaction();
    if (failure) std::rethrow_exception(failure);
    if constexpr (!std::is_void_v<T>) co_return std::move(*value);
#else
    if constexpr (std::is_void_v<T>) { co_await task; if constexpr (IsTask<decltype(reaction())>::value) (void)co_await reaction(); else (void)reaction(); }
    else { T value = co_await task; if constexpr (IsTask<decltype(reaction())>::value) (void)co_await reaction(); else (void)reaction(); co_return value; }
#endif
}

template <typename V = void> Task<V> task_resolve() { co_return; }
// Promise.resolve(valor): una Task ya resuelta.
template <typename T>
Task<std::decay_t<T>> task_resolve(T value) {
    co_return std::move(value);
}

// V30.17: `make_task_vector<T>(arr)` mueve los elementos de un
// `std::vector<T>` (donde T es convertible a Task<U>) a un
// `std::vector<Task<T>>`. Util para `Promise.all<T>` que toma un
// array de tasks como argumento. El truco es construir el vector
// destino con `reserve` y `push_back(std::move(x))` para no requerir
// que `Task<U>` sea copiable.
template <typename Container>
auto make_task_vector(Container&& values) {
    using SrcT = typename std::decay_t<Container>::value_type;
    using DstT = std::decay_t<SrcT>;
    std::vector<DstT> out;
    out.reserve(values.size());
    for (auto& v : values) out.push_back(std::move(v));
    return out;
}

// V30.18: `timeout<T>(task, ms, sentinel)` espera a la task con un
// timeout. Si no completa en `ms` milisegundos, devuelve `sentinel`.
// Implementacion: race entre la task y una task "delay-then-sentinel"
// que duerme `ms` y devuelve el sentinel. Como el race es cooperativo,
// se ejecutan en paralelo: la task hace progreso via co_await a sus
// awaitables, y la task de delay hace progreso via el SleepAwaiter.
template <typename T>
Task<T> timeout(Task<T> task, double ms, T sentinel) {
    // Task de "delay-then-sentinel": duerme ms, luego devuelve sentinel.
    auto delayTask = [](double d, T s) -> Task<T> {
        co_await sleep(d);
        co_return s;
    };
    if (task.done()) co_return co_await task;
    std::vector<Task<T>> candidates;
    candidates.reserve(2);
    candidates.push_back(std::move(task));
    candidates.push_back(delayTask(ms, sentinel));
    co_return race<T>(candidates);
}

// V30.18: `retry<T>(fn, times, delayMs, sentinel)` reintenta la
// task hasta `times` veces si el resultado es `sentinel`. `fn` es
// un callable que produce una Task<T> cada vez (e.g. una lambda
// `() => task()`). Esto es necesario porque Task<T> no es copiable
// ni movible despues de iniciar; el lambda nos permite crear una
// task fresca en cada intento. Si agota los intentos, devuelve
// `sentinel`.
template <typename T>
Task<T> retry(std::function<Task<T>()> fn, int times, double delayMs, T sentinel) {
    for (int i = 0; i < times; i++) {
        T result = co_await timeout<T>(fn(), delayMs, sentinel);
        if (!(result == sentinel)) co_return result;
        if (i < times - 1) co_await sleep(delayMs);
    }
    co_return sentinel;
}

} // namespace ets

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_async.cpp"
#endif
