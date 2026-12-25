// Implementación de runtime/ets_async.hpp (#450). Con ETS_RUNTIME_PRECOMPILED la compila
// runtime_ets_libuv.cpp (siempre presente cuando el programa es asíncrono); si no, la
// incluye la propia cabecera.
#include "runtime/ets_async.hpp"
#include <algorithm>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <deque>
#include <iostream>
#include <mutex>
#include <thread>
namespace ets {
#if defined(ETS_RUNTIME_PRECOMPILED)
thread_local EventLoop defaultEventLoop;
#endif
class BlockingExecutor {
public:
    BlockingExecutor() {
        const auto detected = std::thread::hardware_concurrency();
        const std::size_t count = detected == 0 ? 2 : std::max<std::size_t>(2, std::min<std::size_t>(4, detected));
        workers_.reserve(count);
        for (std::size_t index = 0; index < count; ++index) workers_.emplace_back([this] { work(); });
    }
    BlockingExecutor(const BlockingExecutor&) = delete;
    BlockingExecutor& operator=(const BlockingExecutor&) = delete;
    ~BlockingExecutor() {
        {
            std::lock_guard lock(mutex_);
            stopping_ = true;
        }
        available_.notify_all();
        for (auto& worker : workers_) if (worker.joinable()) worker.join();
    }
    void submit(std::function<void()> job) {
        {
            std::lock_guard lock(mutex_);
            jobs_.push_back(std::move(job));
        }
        available_.notify_one();
    }
private:
    void work() {
        for (;;) {
            std::function<void()> job;
            {
                std::unique_lock lock(mutex_);
                available_.wait(lock, [this] { return stopping_ || !jobs_.empty(); });
                if (stopping_ && jobs_.empty()) return;
                job = std::move(jobs_.front());
                jobs_.pop_front();
            }
            job();
        }
    }
    std::mutex mutex_;
    std::condition_variable available_;
    std::deque<std::function<void()>> jobs_;
    std::vector<std::thread> workers_;
    bool stopping_ = false;
};


ETS_API void blockingSubmit(std::function<void()> job) {
    static BlockingExecutor executor;
    executor.submit(std::move(job));
}
} // namespace ets
namespace ets {
[[noreturn]] ETS_API void unsettledPromise() {
    std::cout.flush(); std::fputs("Warning: Detected unsettled top-level await\n", stderr); std::exit(13);
}
ETS_API CancellationSource createCancellation() { return CancellationSource{}; }
ETS_API CancellationToken cancellationToken(const CancellationSource& source) { return source.token(); }
ETS_API void cancel(const CancellationSource& source) { source.cancel(); defaultEventLoop.notify(); }
ETS_API bool isCancelled(const CancellationToken& token) noexcept { return token.isCancelled(); }
ETS_API void syncWait(Task<void>&& task) { task.start(); while (!task.done()) waitOne(); task.await_resume(); }
ETS_API void syncWait(Task<void>& task) { task.start(); while (!task.done()) waitOne(); task.await_resume(); }
ETS_API void syncWait(const Task<void>& task) { task.start(); while (!task.done()) waitOne(); task.await_resume(); }
ETS_API void spawn(Task<void>&& task) {
    // La tarea ya empezó al crearla (#365): solo se entrega al EventLoop.
    auto handle = task.release();
    if (!handle) return;
    defaultEventLoop.detach(handle);
}
ETS_API Task<void> sleep(double milliseconds) { co_await SleepAwaiter{milliseconds}; }
ETS_API Task<void> delay(double ms) { return sleep(ms); }
} // namespace ets

// Métodos movidos de la cabecera (#450).
ETS_API bool ets::SleepAwaiter::await_ready() const noexcept { return milliseconds <= 0; }
ETS_API void ets::SleepAwaiter::await_suspend(std::coroutine_handle<> handle) const { defaultEventLoop.waitUntil(std::chrono::steady_clock::now() + std::chrono::milliseconds(static_cast<long long>(milliseconds)), handle); }
ETS_API void ets::SleepAwaiter::await_resume() const noexcept {}
