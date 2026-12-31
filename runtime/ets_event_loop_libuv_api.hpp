// Backend libuv del EventLoop — header ligero (pre-compilable).
//
// Este header SOLO contiene DECLARACIONES. Las definiciones estan en
// runtime_ets_libuv.cpp, que se compila una vez a un .o cacheado.
//
// Reglas de lifetime:
//   - Todo uv_handle_t inicializado vive en un objeto reservado en heap.
//   - Un objeto no se mueve ni se destruye hasta el callback de uv_close.
//   - Las PollEntry viven en std::list para que los timers puedan apuntarlas
//     sin que una nueva espera sobre el mismo fd invalide su direccion.
//   - UV_RUN_NOWAIT cuando no hay handles que esperar.
//   - CancellationToken chequeado en runOne al inicio (idem Fase 2B.3).
//
// NO incluir directamente. Usar runtime/ets_event_loop.hpp.

#pragma once

#include "runtime/ets_clock.hpp"
#include <deque>
#include <coroutine>
#include <cstdint>
#include <functional>
#include <list>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

#include <uv.h>

#include "ets_event_loop_iface.hpp"

namespace ets {

class LibuvEventLoop;

// Un setTimeout o setInterval en marcha. El bucle lo conserva hasta que termina
// o se cancela; los Timer del programa solo lo referencian.
struct UserTimer {
    uv_timer_t handle{};
    std::function<void()> callback;
    LibuvEventLoop* loop = nullptr;
    bool repeat = false;
    bool closing = false;
    bool refed = true;
    std::list<std::shared_ptr<UserTimer>>::iterator selfIt{};
    bool hasSelfIt = false;
};

// Un watchFs en marcha: un handle por directorio (con `recursive`, también los
// subdirectorios y los que se creen). Igual que UserTimer: lo conserva el bucle.
struct UserWatch {
    struct Entry {
        uv_fs_event_t handle{};
        std::string directory;  // ruta vigilada
        std::string prefix;     // relativa a la raíz: "" o "sub/"
        std::shared_ptr<UserWatch> owner;
    };
    std::function<void(const std::string&, int)> callback;
    LibuvEventLoop* loop = nullptr;
    bool recursive = false;
    bool closing = false;
    std::list<Entry*> entries;
};

class LibuvEventLoop final : public IEventLoop {
public:
    LibuvEventLoop();
    LibuvEventLoop(const LibuvEventLoop&) = delete;
    LibuvEventLoop& operator=(const LibuvEventLoop&) = delete;
    ~LibuvEventLoop() override;

    void waitFor(int fd, short events, std::coroutine_handle<> handle) override;
    void waitForUntil(int fd, short events, std::chrono::steady_clock::time_point deadline,
                      CancellationToken token, WaitResult* result,
                      std::coroutine_handle<> handle) override;
    void waitUntil(std::chrono::steady_clock::time_point deadline,
                   std::coroutine_handle<> handle) override;
    void detach(std::coroutine_handle<> handle) override;
    void post(std::coroutine_handle<> handle) override;
    void notify() noexcept override;

    // Acceso al uv_loop_t raw. Para integracion con APIs y event loop
    // externos (e.g. uv_getaddrinfo directo). El caller es responsable
    // de no corromper el estado interno.
    uv_loop_t* raw_loop() noexcept;
    uv_async_t* raw_wake() noexcept;

    void runOne() override;
    // Finish owned detached tasks without entering the permanent service loop.
    void drainDetached();
    // V26: run() bloquea el thread actual hasta que stop() se llame.
    // Pensado para ejecutarse en un thread dedicado de un
    // MultiLoopRunner. NO es seguro llamar runOne() y run() en el
    // mismo loop.
    void run();
    // setTimeout / setInterval (runtime/ets_timer.hpp).
    std::shared_ptr<UserTimer> startUserTimer(std::function<void()> callback, uint64_t ms, bool repeat);
    void closeUserTimer(UserTimer* timer) noexcept;
    void refUserTimer(UserTimer* timer) noexcept;
    void unrefUserTimer(UserTimer* timer) noexcept;
    // watchFs / unwatchFs (runtime/ets_fs_watcher.hpp). nullptr si no se puede vigilar.
    std::shared_ptr<UserWatch> startUserWatch(const std::string& path,
        std::function<void(const std::string&, int)> callback, bool recursive);
    void closeUserWatch(UserWatch* watch) noexcept;
    // Sigue mientras queden temporizadores (o tareas que lancen); stop() lo corta.
    void runTimers();
    // new Promise: tareas que esperan a que alguien llame a resolve. No despierta a nadie por
    // sí mismo: si no queda nada más, el programa ha terminado, como en Node.
    void promiseWait(int change) noexcept { promiseWaits_ += change; }
    // Reanuda en esta vuelta del bucle, después del callback en curso. Solo desde su hilo.
    // Los pasos de una promesa (resolve, .then) y queueMicrotask comparten la misma cola FIFO,
    // que se vacía tras cada callback de libuv, como en JavaScript.
    void resumeLater(std::coroutine_handle<> handle) { turns_.push_back(Turn{handle, {}}); }
    void queueMicrotask(std::function<void()> callback) { turns_.push_back(Turn{{}, std::move(callback)}); }
    // Trabajo en otro hilo que acabará con post().
    void externalJob(int change) noexcept { externalJobs_.fetch_add(change); }
    bool stalled();
    // Workers (#445): ¿queda algo que este bucle deba esperar?
    bool hasPendingWork();
    // Descarta sin reanudar todo lo pendiente (terminate() de un worker).
    void abandon() noexcept;
    // Guarda compartida para hilos externos (BlockingAwaiter): se anula bajo lock en abandon() y ~LibuvEventLoop().
    struct LoopGuard {
        std::mutex mu;
        LibuvEventLoop* loop = nullptr;
    };
    std::shared_ptr<LoopGuard> loopGuard() const noexcept { return guard_; }
    // Otro hilo avisará (uv_async): esperar dormido aunque no quede nada propio.
    void expectExternalWake(bool wanted) noexcept { externalWake_ = wanted; }
    // V26: solicita a run() que termine tras el `it` ciclo de eventos.
    // Thread-safe (puede llamarse desde otro thread).
    void stop() noexcept;

private:
    struct TimerEntry;
    struct PollState;
    struct Turn { std::coroutine_handle<> handle{}; std::function<void()> callback; };
    struct PollEntry {
        int fd = -1;
        short events = 0;
        std::coroutine_handle<> handle;
        std::chrono::steady_clock::time_point deadline;
        CancellationToken token;
        WaitResult* result = nullptr;
        bool fired = false;
        TimerEntry* timeoutTimer = nullptr;
        PollState* parent = nullptr;
    };
    struct PollState {
        uv_poll_t poll{};
        std::list<PollEntry> entries;
        bool closing = false;
        int fd = -1;
        LibuvEventLoop* loop = nullptr;
        std::list<std::unique_ptr<PollState>>::iterator closingIt{};
        bool hasClosingIt = false;
    };
    struct TimerEntry {
        uv_timer_t handle{};
        std::coroutine_handle<> coroutine;
        PollEntry* pollPtr = nullptr;
        bool fired = false;
        bool closing = false;
        LibuvEventLoop* loop = nullptr;
        std::list<std::unique_ptr<TimerEntry>>::iterator selfIt{};
        bool hasSelfIt = false;
    };
    struct DetachedEntry { std::coroutine_handle<> handle; bool fired; };

    static void onPoll(uv_poll_t* h, int status, int events);
    static void onTimerForPoll(uv_timer_t* h);
    static void onTimerForWait(uv_timer_t* h);
    static void onTimerClosed(uv_handle_t* h);
    static void onPollClosed(uv_handle_t* h);
    static void onWake(uv_async_t* h);
    static void onUserTimer(uv_timer_t* h);
    static void onUserTimerClosed(uv_handle_t* h);
    static void onUserWatch(uv_fs_event_t* h, const char* filename, int events, int status);
    static void onUserWatchClosed(uv_handle_t* h);
    bool addWatchEntry(const std::shared_ptr<UserWatch>& watch, const std::string& directory, const std::string& prefix);
    static void closeWatchEntry(UserWatch::Entry* entry) noexcept;

    TimerEntry* createTimer();
    void closeTimer(TimerEntry* timer) noexcept;
    void closePoll(int fd, PollState* state) noexcept;
    void eraseClosedTimer(TimerEntry* timer) noexcept;
    void eraseClosedPoll(PollState* state) noexcept;
    void processCancellations();
    void cleanupFiredPollEntries();
    void drainReady();

    uv_loop_t loop_{};
    uv_async_t wake_{};
    std::unordered_map<int, std::unique_ptr<PollState>> polls_;
    std::list<std::unique_ptr<PollState>> closingPolls_;
    std::list<std::unique_ptr<TimerEntry>> timers_;
    std::list<std::shared_ptr<UserTimer>> userTimers_;
    std::size_t refedUserTimers_ = 0;
    std::list<std::shared_ptr<UserWatch>> userWatches_;
    std::vector<DetachedEntry> detached_;
    std::mutex postedMutex_;
    std::vector<std::coroutine_handle<>> posted_;
    std::vector<std::coroutine_handle<>> ready_;
    std::deque<Turn> turns_;
    bool drainTurns();
    std::vector<std::coroutine_handle<>> detached_to_reap_;
    // V26: stop() solicita al run() terminar.
    std::atomic<bool> stop_{false};
    bool blockWhenIdle_ = false;
    bool externalWake_ = false;
    int promiseWaits_ = 0;
    std::atomic<int> externalJobs_{0};
    std::shared_ptr<LoopGuard> guard_;
};

}  // namespace ets
