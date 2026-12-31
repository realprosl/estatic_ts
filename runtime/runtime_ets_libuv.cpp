// runtime_ets_libuv.cpp — Definiciones de LibuvEventLoop.
//
// V29.3: libuv es el unico backend soportado. El archivo se compila
// siempre (sin -DETS_EVENT_BACKEND_LIBUV). El .o cacheado vive en
// build/runtime_ets_libuv.o.
//
// Compilado una vez a build/runtime_ets_libuv.o (cacheado por hash de
// version + backend). El usuario enlaza este .o con su programa
// generado sin tener que recompilar el runtime.
//
// Uso:
//   g++ -c runtime/runtime_ets_libuv.cpp -o build/runtime_ets_libuv.o \
//       -std=c++20 -I/path/al/checkout
//   g++ build/runtime_ets_libuv.o programa.cpp -luv -pthread -o programa

#include "runtime/ets_core.hpp"
#include "ets_event_loop_libuv_api.hpp"

#include <algorithm>
#include <poll.h>
#include <cstdlib>
#include <filesystem>
#include <system_error>

namespace ets {

LibuvEventLoop::LibuvEventLoop() {
    if (uv_loop_init(&loop_) != 0) std::abort();
    loop_.data = this;
    if (uv_async_init(&loop_, &wake_, onWake) != 0) std::abort();
    wake_.data = this;
    guard_ = std::make_shared<LoopGuard>();
    guard_->loop = this;
}

LibuvEventLoop::~LibuvEventLoop() {
    if (guard_) {
        std::lock_guard lock(guard_->mu);
        guard_->loop = nullptr;
    }
    // Destruir primero las corrutinas detached_ para que cualquier objeto RAII
    // en sus frames cierre sus handles de libuv antes de drenar el loop y llamar
    // a uv_loop_close() (evita UV_EBUSY).
    auto detached = std::move(detached_);
    detached_.clear();
    ready_.clear(); turns_.clear();
    {
        std::lock_guard lock(postedMutex_);
        posted_.clear();
    }
    for (auto& d : detached) {
        if (d.handle) d.handle.destroy();
    }
    detached.clear();

    // uv_close es asincrono: la memoria que contiene un uv_handle_t debe
    // sobrevivir hasta su callback de cierre. closeTimer/closePoll mueven o
    // conservan el ownership y los callbacks eliminan finalmente el objeto.
    for (auto& timer : timers_) closeTimer(timer.get());
    while (!userTimers_.empty()) closeUserTimer(userTimers_.front().get());
    while (!userWatches_.empty()) closeUserWatch(userWatches_.front().get());
    while (!polls_.empty()) {
        auto it = polls_.begin();
        closePoll(it->first, it->second.get());
    }
    uv_close(reinterpret_cast<uv_handle_t*>(&wake_), nullptr);
    uv_run(&loop_, UV_RUN_DEFAULT);

    if (!timers_.empty() || !closingPolls_.empty()) std::abort();
    if (uv_loop_close(&loop_) != 0) std::abort();
}

LibuvEventLoop::TimerEntry* LibuvEventLoop::createTimer() {
    auto timer = std::make_unique<TimerEntry>();
    timer->loop = this;
    TimerEntry* raw = timer.get();
    timers_.push_back(std::move(timer));
    raw->selfIt = std::prev(timers_.end());
    raw->hasSelfIt = true;
    if (uv_timer_init(&loop_, &raw->handle) != 0) std::abort();
    raw->handle.data = raw;
    return raw;
}

void LibuvEventLoop::closeTimer(TimerEntry* timer) noexcept {
    if (!timer || timer->closing) return;
    timer->closing = true;
    timer->pollPtr = nullptr;
    uv_timer_stop(&timer->handle);
    uv_close(reinterpret_cast<uv_handle_t*>(&timer->handle), onTimerClosed);
}

void LibuvEventLoop::closePoll(int fd, PollState* state) noexcept {
    if (!state || state->closing) return;
    state->closing = true;
    uv_poll_stop(&state->poll);

    auto it = polls_.find(fd);
    if (it == polls_.end() || it->second.get() != state) std::abort();
    closingPolls_.push_back(std::move(it->second));
    state->closingIt = std::prev(closingPolls_.end());
    state->hasClosingIt = true;
    polls_.erase(it);
    uv_close(reinterpret_cast<uv_handle_t*>(&state->poll), onPollClosed);
}

void LibuvEventLoop::eraseClosedTimer(TimerEntry* timer) noexcept {
    if (!timer || !timer->hasSelfIt) std::abort();
    auto it = timer->selfIt;
    timer->hasSelfIt = false;
    timers_.erase(it);
}

void LibuvEventLoop::eraseClosedPoll(PollState* state) noexcept {
    if (!state || !state->hasClosingIt) std::abort();
    auto it = state->closingIt;
    state->hasClosingIt = false;
    closingPolls_.erase(it);
}

void LibuvEventLoop::waitFor(int fd, short events, std::coroutine_handle<> handle) {
    waitForUntil(fd, events, std::chrono::steady_clock::time_point::max(),
                 CancellationToken{}, nullptr, handle);
}

void LibuvEventLoop::waitForUntil(int fd, short events,
                                   std::chrono::steady_clock::time_point deadline,
                                   CancellationToken token, WaitResult* result,
                                   std::coroutine_handle<> handle) {
    auto it = polls_.find(fd);
    if (it == polls_.end()) {
        auto state = std::make_unique<PollState>();
        state->fd = fd;
        state->loop = this;
        if (uv_poll_init(&loop_, &state->poll, fd) != 0) std::abort();
        state->poll.data = state.get();
        it = polls_.emplace(fd, std::move(state)).first;
    }
    PollState& ps = *it->second;
    PollEntry e;
    e.fd = fd;
    e.events = events;
    e.handle = handle;
    e.deadline = deadline;
    e.token = std::move(token);
    e.result = result;
    e.fired = false;
    e.parent = &ps;
    ps.entries.push_back(e);
    auto& back = ps.entries.back();
    back.parent = &ps;
    ps.poll.data = &ps;
    // #296: libuv no usa las constantes de poll() (POLLOUT=4 es UV_DISCONNECT):
    // se traducen, y el poll espera la unión de las esperas pendientes del fd.
    int uvEvents = 0;
    for (const auto& pending : ps.entries) {
        if (pending.fired) continue;
        if (pending.events & POLLIN) uvEvents |= UV_READABLE;
        if (pending.events & POLLOUT) uvEvents |= UV_WRITABLE;
        if (pending.events & POLLPRI) uvEvents |= UV_PRIORITIZED;
    }
    if (uv_poll_start(&ps.poll, uvEvents, onPoll) != 0) std::abort();
    if (deadline != std::chrono::steady_clock::time_point::max()) {
        const auto now = std::chrono::steady_clock::now();
        const auto ms = deadline <= now ? 0
            : std::chrono::duration_cast<std::chrono::milliseconds>(deadline - now).count();
        TimerEntry* timer = createTimer();
        timer->coroutine = nullptr;
        timer->pollPtr = &back;
        back.timeoutTimer = timer;
        if (uv_timer_start(&timer->handle, onTimerForPoll, ms, 0) != 0) std::abort();
    }
}

void LibuvEventLoop::waitUntil(std::chrono::steady_clock::time_point deadline,
                                std::coroutine_handle<> handle) {
    TimerEntry* timer = createTimer();
    timer->coroutine = handle;
    const auto now = std::chrono::steady_clock::now();
    const auto ms = deadline <= now ? 0
        : std::chrono::duration_cast<std::chrono::milliseconds>(deadline - now).count();
    if (uv_timer_start(&timer->handle, onTimerForWait, ms, 0) != 0) std::abort();
}

void LibuvEventLoop::detach(std::coroutine_handle<> handle) {
    if (!handle) return;
    // V26: si el handle ya termino, destruyo inmediatamente (sin pasar
    // por detached_). Esto convierte el caso comun de detach post-fire
    // en O(1) sin alocacion de vector.
    if (handle.done()) { handle.destroy(); return; }
    detached_.push_back({handle, false});
}

void LibuvEventLoop::post(std::coroutine_handle<> handle) {
    {
        std::lock_guard lock(postedMutex_);
        posted_.push_back(handle);
    }
    uv_async_send(&wake_);
}

void LibuvEventLoop::notify() noexcept { uv_async_send(&wake_); }

void LibuvEventLoop::stop() noexcept {
    stop_.store(true, std::memory_order_release);
    uv_async_send(&wake_);  // despierta al loop si esta bloqueado
}

// V26: run() bloquea hasta que stop() se llame desde otro thread.
// Cada iteracion hace uv_run(UV_RUN_ONCE). Asi onWake tiene la
// oportunidad de ejecutarse (consume posted_/ready_ y procesa stop_).
// El cleanup final de handles lo hace el destructor; run() solo
// sale del bucle.
void LibuvEventLoop::drainDetached() {
    while ((!detached_.empty() || !detached_to_reap_.empty() || !userWatches_.empty() || !turns_.empty()) &&
           !stop_.load(std::memory_order_acquire) && !stalled()) {
        // Sin tareas pendientes solo quedan watchFs: se espera sin consumir CPU.
        blockWhenIdle_ = detached_.empty() && detached_to_reap_.empty() && ready_.empty() && turns_.empty();
        runOne();
    }
    blockWhenIdle_ = false;
}

void LibuvEventLoop::run() {
    stop_.store(false, std::memory_order_release);
    blockWhenIdle_ = true;
    while (!stop_.load(std::memory_order_acquire)) {
        runOne();
    }
    blockWhenIdle_ = false;
}

// Código del programa llamado desde libuv. Si acaba el worker, la señal no puede cruzar uv_run (dejaría a
// medias sus listas): se queda aquí, no se llama a nadie más, y el hilo acaba al volver del bucle.
template <typename F> static void userCallback(F&& call) {
#if defined(ETS_EXCEPTIONS)
    if (ets_thread_exiting) return;
    try { call(); } catch (const ets::workers::WorkerExitSignal&) {}
#else
    call();
#endif
}

std::shared_ptr<UserTimer> LibuvEventLoop::startUserTimer(std::function<void()> callback, uint64_t ms, bool repeat) {
    auto timer = std::make_shared<UserTimer>();
    if (uv_timer_init(&loop_, &timer->handle) != 0) return nullptr;
    timer->callback = std::move(callback);
    timer->loop = this;
    timer->repeat = repeat;
    timer->handle.data = timer.get();
    userTimers_.push_back(timer);
    timer->selfIt = std::prev(userTimers_.end());
    timer->hasSelfIt = true;
    ++refedUserTimers_;
    // Un intervalo de 0 ms no se repite en libuv: como en Node, el mínimo es 1.
    if (repeat && ms == 0) ms = 1;
    if (uv_timer_start(&timer->handle, onUserTimer, ms, repeat ? ms : 0) != 0) closeUserTimer(timer.get());
    return timer;
}

void LibuvEventLoop::refUserTimer(UserTimer* timer) noexcept {
    if (!timer || timer->closing || timer->refed) return;
    timer->refed = true;
    ++refedUserTimers_;
    uv_ref(reinterpret_cast<uv_handle_t*>(&timer->handle));
}

void LibuvEventLoop::unrefUserTimer(UserTimer* timer) noexcept {
    if (!timer || timer->closing || !timer->refed) return;
    timer->refed = false;
    if (refedUserTimers_ > 0) --refedUserTimers_;
    uv_unref(reinterpret_cast<uv_handle_t*>(&timer->handle));
}

void LibuvEventLoop::onUserTimer(uv_timer_t* h) {
    auto* timer = static_cast<UserTimer*>(h->data);
    auto* loop = timer->loop;
    // El callback puede cancelar su propio temporizador: la memoria (y la
    // clausura en marcha) viven hasta onUserTimerClosed.
    if (timer->callback) userCallback([&] { timer->callback(); });
    if (!timer->repeat) loop->closeUserTimer(timer);
    loop->drainTurns();
}

void LibuvEventLoop::closeUserTimer(UserTimer* timer) noexcept {
    if (timer->closing) return;
    timer->closing = true;
    if (timer->refed) {
        timer->refed = false;
        if (refedUserTimers_ > 0) --refedUserTimers_;
    }
    if (!timer->hasSelfIt) std::abort();
    auto found = timer->selfIt;
    timer->hasSelfIt = false;
    // libuv usa el handle hasta el callback de cierre: hasta entonces lo retiene.
    timer->handle.data = new std::shared_ptr<UserTimer>(std::move(*found));
    userTimers_.erase(found);
    uv_timer_stop(&timer->handle);
    uv_close(reinterpret_cast<uv_handle_t*>(&timer->handle), onUserTimerClosed);
}

void LibuvEventLoop::onUserTimerClosed(uv_handle_t* h) {
    auto* owner = static_cast<std::shared_ptr<UserTimer>*>(h->data);
    (*owner)->callback = nullptr;
    delete owner;
}

std::shared_ptr<UserWatch> LibuvEventLoop::startUserWatch(const std::string& path,
    std::function<void(const std::string&, int)> callback, bool recursive) {
    auto watch = std::make_shared<UserWatch>();
    watch->callback = std::move(callback);
    watch->loop = this;
    watch->recursive = recursive;
    if (!addWatchEntry(watch, path, "")) return nullptr;
    userWatches_.push_back(watch);
    return watch;
}

// Vigila un directorio y, con `recursive`, sus subdirectorios (inotify no es
// recursivo). Los enlaces simbólicos no se siguen: podrían formar un ciclo.
bool LibuvEventLoop::addWatchEntry(const std::shared_ptr<UserWatch>& watch, const std::string& directory, const std::string& prefix) {
    for (const auto* known : watch->entries) if (known->directory == directory) return true;
    auto* entry = new UserWatch::Entry;
    if (uv_fs_event_init(&loop_, &entry->handle) != 0) { delete entry; return false; }
    entry->directory = directory;
    entry->prefix = prefix;
    entry->owner = watch;
    entry->handle.data = entry;
    if (uv_fs_event_start(&entry->handle, onUserWatch, directory.c_str(), 0) != 0) { closeWatchEntry(entry); return false; }
    watch->entries.push_back(entry);
    if (watch->recursive) {
        std::error_code error;
        for (std::filesystem::directory_iterator it(directory, error), end; !error && it != end; it.increment(error)) {
            std::error_code kind;
            if (it->is_symlink(kind) || !it->is_directory(kind)) continue;
            const std::string name = it->path().filename().string();
            addWatchEntry(watch, directory + "/" + name, prefix + name + "/");
        }
    }
    return true;
}

void LibuvEventLoop::onUserWatch(uv_fs_event_t* h, const char* filename, int events, int status) {
    auto* entry = static_cast<UserWatch::Entry*>(h->data);
    // El callback puede cancelar la vigilancia: se retiene hasta que acabe.
    const std::shared_ptr<UserWatch> watch = entry->owner;
    if (status < 0 || watch->closing) return;
    const std::string name = filename ? filename : "";
    if (watch->recursive && !name.empty()) {
        const std::string path = entry->directory + "/" + name;
        std::error_code error;
        if (!std::filesystem::is_symlink(path, error) && std::filesystem::is_directory(path, error)) {
            watch->loop->addWatchEntry(watch, path, entry->prefix + name + "/");
        } else if (!std::filesystem::exists(path, error)) {
            // Un directorio borrado deja de vigilarse (se puede volver a crear).
            for (auto it = watch->entries.begin(); it != watch->entries.end();) {
                const std::string& known = (*it)->directory;
                if (known == path || known.compare(0, path.size() + 1, path + "/") == 0) {
                    closeWatchEntry(*it);
                    it = watch->entries.erase(it);
                } else ++it;
            }
        }
    }
    if (watch->callback) userCallback([&] { watch->callback(entry->prefix + name, events); });
    watch->loop->drainTurns();
}

void LibuvEventLoop::closeWatchEntry(UserWatch::Entry* entry) noexcept {
    uv_fs_event_stop(&entry->handle);
    uv_close(reinterpret_cast<uv_handle_t*>(&entry->handle), onUserWatchClosed);
}

void LibuvEventLoop::onUserWatchClosed(uv_handle_t* h) {
    auto* entry = static_cast<UserWatch::Entry*>(h->data);
    // El último handle libera el callback y sus capturas.
    if (entry->owner.use_count() == 1) entry->owner->callback = nullptr;
    delete entry;
}

void LibuvEventLoop::closeUserWatch(UserWatch* watch) noexcept {
    if (watch->closing) return;
    watch->closing = true;
    for (auto* entry : watch->entries) closeWatchEntry(entry);
    watch->entries.clear();
    userWatches_.remove_if([watch](const auto& known) { return known.get() == watch; });
}

void LibuvEventLoop::runTimers() {
    while ((refedUserTimers_ > 0 || !userWatches_.empty() || !detached_.empty() || !detached_to_reap_.empty() || !turns_.empty()) &&
           !stop_.load(std::memory_order_acquire) && !stalled()) {
        blockWhenIdle_ = ready_.empty() && turns_.empty();
        runOne();
    }
    blockWhenIdle_ = false;
}

bool LibuvEventLoop::stalled() {
    if (promiseWaits_ == 0 || externalWake_ || externalJobs_.load() > 0) return false;
    { std::lock_guard lock(postedMutex_); if (!posted_.empty()) return false; }
    if (!ready_.empty() || !turns_.empty() || !timers_.empty() || !polls_.empty() || refedUserTimers_ > 0 || !userWatches_.empty()) return false;
    if (std::any_of(detached_.begin(), detached_.end(), [](const auto& entry) { return entry.handle.done(); })) return false;
    // Lo demás (procesos, sockets, DNS) son handles o peticiones de libuv; wake_ siempre lo está.
    uv_unref(reinterpret_cast<uv_handle_t*>(&wake_));
    const bool alive = uv_loop_alive(&loop_) != 0;
    uv_ref(reinterpret_cast<uv_handle_t*>(&wake_));
    return !alive;
}

bool LibuvEventLoop::hasPendingWork() {
    if (stalled()) return false;
    { std::lock_guard lock(postedMutex_); if (!posted_.empty()) return true; }
    const bool timers = std::any_of(timers_.begin(), timers_.end(),
        [](const auto& timer) { return !timer->closing; });
    return timers || !ready_.empty() || !turns_.empty() || !polls_.empty() || refedUserTimers_ > 0 ||
           !userWatches_.empty() || !detached_.empty() || !detached_to_reap_.empty();
}

void LibuvEventLoop::abandon() noexcept {
    if (guard_) {
        std::lock_guard lock(guard_->mu);
        guard_->loop = nullptr;
    }
    while (!userTimers_.empty()) closeUserTimer(userTimers_.front().get());
    while (!userWatches_.empty()) closeUserWatch(userWatches_.front().get());
    for (auto& timer : timers_) closeTimer(timer.get());
    while (!polls_.empty()) closePoll(polls_.begin()->first, polls_.begin()->second.get());
    { std::lock_guard lock(postedMutex_); posted_.clear(); }
    ready_.clear(); turns_.clear();
    // Destruir un marco puede soltar otras tareas sin acabar, que vuelven aquí.
    for (auto handle : detached_to_reap_) detached_.push_back({handle, false});
    detached_to_reap_.clear();
    std::vector<void*> destroyed;
    while (!detached_.empty()) {
        const auto handle = detached_.back().handle;
        detached_.pop_back();
        if (std::find(destroyed.begin(), destroyed.end(), handle.address()) != destroyed.end()) continue;
        destroyed.push_back(handle.address());
        handle.destroy();
    }
    uv_run(&loop_, UV_RUN_NOWAIT);
}

uv_loop_t* LibuvEventLoop::raw_loop() noexcept { return &loop_; }
uv_async_t* LibuvEventLoop::raw_wake() noexcept { return &wake_; }

void LibuvEventLoop::runOne() {
    // La cancelacion puede haberse solicitado antes de entrar al loop. Hay
    // que procesarla antes de bloquear en uv_run.
    const bool turned = drainTurns();
    processCancellations();
    cleanupFiredPollEntries();

    bool hasPosted;
    { std::lock_guard lock(postedMutex_); hasPosted = !posted_.empty(); }
    const bool hasTimers = std::any_of(timers_.begin(), timers_.end(),
        [](const auto& timer) { return !timer->closing; });
    bool hasPolls = !polls_.empty();
    // Si se espera a un resolve, o hay un setTimeout, algo del bucle avisará: se duerme.
    if (turned) {
        // Quien espera puede tener ya lo suyo: si no, volverá a llamar, y entonces tocan temporizadores y E/S.
    } else if ((promiseWaits_ > 0 || refedUserTimers_ > 0) && !hasPosted && ready_.empty()) {
        uv_run(&loop_, UV_RUN_ONCE);
    } else if (!blockWhenIdle_ && (hasPosted || !ready_.empty() || (!hasTimers && !hasPolls && !externalWake_))) {
        uv_run(&loop_, UV_RUN_NOWAIT);
    } else {
        uv_run(&loop_, UV_RUN_ONCE);
    }

    // Una cancelacion puede llegar mientras uv_run estaba bloqueado.
    processCancellations();
    cleanupFiredPollEntries();
    drainReady();

    // Cleanup detached done.
    // detached_to_reap_ se llena desde onWake / detach con handle.done().
    for (auto h : detached_to_reap_) {
        if (h && h.done()) h.destroy();
    }
    detached_to_reap_.clear();
    // Adicionalmente, limpiar handles que se marcaron done entre los
    // callbacks (caso normal: resume() dentro de onPoll hace handle
    // done). Esto sigue siendo O(K) sobre los que dispararon en este
    // ciclo.
    for (auto& d : detached_) {
        if (d.handle.done()) detached_to_reap_.push_back(d.handle);
    }
    if (!detached_to_reap_.empty()) {
        // Erase them all
        detached_.erase(
            std::remove_if(detached_.begin(), detached_.end(),
                           [](const DetachedEntry& d){ return d.handle.done(); }),
            detached_.end());
        for (auto h : detached_to_reap_) if (h && h.done()) h.destroy();
        detached_to_reap_.clear();
    }
}

void LibuvEventLoop::processCancellations() {
    for (auto& [fd, state] : polls_) {
        static_cast<void>(fd);
        for (auto& entry : state->entries) {
            if (entry.fired || !entry.token.isCancelled()) continue;
            entry.fired = true;
            if (entry.result) *entry.result = WaitResult::cancelled;
            ready_.push_back(entry.handle);
            if (entry.timeoutTimer) {
                TimerEntry* timer = entry.timeoutTimer;
                entry.timeoutTimer = nullptr;
                timer->pollPtr = nullptr;
                timer->fired = true;
                closeTimer(timer);
            }
        }
    }
}

void LibuvEventLoop::cleanupFiredPollEntries() {
    std::vector<std::pair<int, PollState*>> empty;
    for (auto& [fd, state] : polls_) {
        const auto before = state->entries.size();
        state->entries.remove_if([](const PollEntry& entry) { return entry.fired; });
        if (state->entries.empty()) {
            empty.push_back({fd, state.get()});
        } else if (state->entries.size() != before && !state->closing) {
            int uvEvents = 0;
            for (const auto& pending : state->entries) {
                if (pending.events & POLLIN) uvEvents |= UV_READABLE;
                if (pending.events & POLLOUT) uvEvents |= UV_WRITABLE;
                if (pending.events & POLLPRI) uvEvents |= UV_PRIORITIZED;
            }
            if (uvEvents != 0) uv_poll_start(&state->poll, uvEvents, onPoll);
        }
    }
    for (const auto& [fd, state] : empty) closePoll(fd, state);
}

void LibuvEventLoop::drainReady() {
    std::vector<std::coroutine_handle<>> ready;
    ready.swap(ready_);
    for (auto handle : ready) {
        if (ets_thread_exiting) return;  // un worker que acaba no reanuda nada más
        if (handle && !handle.done()) handle.resume();
        drainTurns();
    }
    drainTurns();
}

bool LibuvEventLoop::drainTurns() {
    const bool any = !turns_.empty();
    // Se saca antes de seguir: lo que se reanuda puede volver a entrar aquí.
    while (!turns_.empty() && !ets_thread_exiting) {
        auto turn = std::move(turns_.front()); turns_.pop_front();
        if (turn.callback) userCallback([&] { turn.callback(); });
        else if (turn.handle && !turn.handle.done()) turn.handle.resume();
    }
    return any;
}

void LibuvEventLoop::onPoll(uv_poll_t* h, int status, int events) {
    auto* ps = static_cast<PollState*>(h->data);
    auto* self = ps->loop;
    for (auto& e : ps->entries) {
        if (e.fired) continue;
        const bool matched = (status < 0) ||
            ((events & UV_DISCONNECT) != 0) ||
            ((e.events & POLLIN) && (events & UV_READABLE)) ||
            ((e.events & POLLOUT) && (events & UV_WRITABLE)) ||
            ((e.events & POLLPRI) && (events & UV_PRIORITIZED));
        if (!matched) continue;
        e.fired = true;
        if (e.result) *e.result = WaitResult::ready;
        if (e.timeoutTimer) {
            TimerEntry* timer = e.timeoutTimer;
            e.timeoutTimer = nullptr;
            timer->pollPtr = nullptr;
            timer->fired = true;
            self->closeTimer(timer);
        }
        self->ready_.push_back(e.handle);
    }
}

void LibuvEventLoop::onTimerForPoll(uv_timer_t* h) {
    auto* t = static_cast<TimerEntry*>(h->data);
    if (t->fired) return;
    t->fired = true;
    PollEntry* entry = t->pollPtr;
    t->pollPtr = nullptr;
    if (entry && !entry->fired) {
        entry->fired = true;
        entry->timeoutTimer = nullptr;
        if (entry->result) *entry->result = WaitResult::timedOut;
        t->loop->ready_.push_back(entry->handle);
    }
    t->loop->closeTimer(t);
}

void LibuvEventLoop::onTimerForWait(uv_timer_t* h) {
    auto* t = static_cast<TimerEntry*>(h->data);
    if (t->fired) return;
    t->fired = true;
    t->loop->ready_.push_back(t->coroutine);
    t->loop->closeTimer(t);
}

void LibuvEventLoop::onTimerClosed(uv_handle_t* h) {
    auto* timer = static_cast<TimerEntry*>(h->data);
    timer->loop->eraseClosedTimer(timer);
}

void LibuvEventLoop::onPollClosed(uv_handle_t* h) {
    auto* state = static_cast<PollState*>(h->data);
    state->loop->eraseClosedPoll(state);
}

void LibuvEventLoop::onWake(uv_async_t* h) {
    auto* self = static_cast<LibuvEventLoop*>(h->data);
    std::vector<std::coroutine_handle<>> rp;
    { std::lock_guard lk(self->postedMutex_); rp.swap(self->posted_); }
    self->ready_.insert(self->ready_.end(), rp.begin(), rp.end());
}

}  // namespace ets

// Implementación de ets_async.hpp (#450): este objeto se enlaza siempre que el
// programa es asíncrono, también con compiladores que solo conocen la lista de #377.
#if defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_async.cpp"
#endif
