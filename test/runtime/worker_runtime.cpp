// Pruebas del motor de workers (#445): runtime/ets_worker.hpp.
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <thread>
#include <vector>

#include "runtime/ets_runtime.hpp"
#include "runtime/ets_timer.hpp"
#include "runtime/ets_worker.hpp"

using ets::workers::ParentPort;
using ets::workers::Worker;
using ets::workers::runUntilIdle;
using Numbers = Worker<double, double>;
using NumberPort = ParentPort<double, double>;

#define CHECK(condition) do { if (!(condition)) { std::fprintf(stderr, "fallo en línea %d: %s\n", __LINE__, #condition); std::exit(1); } } while (0)

static std::string order;
static void watch(Numbers& worker, std::vector<double>& received) {
    worker.onOnline([] { order += "online "; });
    worker.onMessage([&received](double value) { order += "message "; received.push_back(value); });
    worker.onError([](const std::string& text) { order += "error:" + text + " "; });
    worker.onExit([](int code) { order += "exit:" + std::to_string(code) + " "; });
}

static void sums() {
    order.clear(); std::vector<double> got;
    Numbers worker([](NumberPort& port) { double total = 0; for (int i = 0; i < 1000; ++i) total += i; port.postMessage(total); });
    watch(worker, got); runUntilIdle();
    CHECK(got.size() == 1 && got[0] == 499500);
    CHECK(order == "online message exit:0 ");
}

static void pingPong() {
    order.clear(); std::vector<double> got;
    Numbers worker([](NumberPort& port) {
        port.onMessage([&port](double value) { if (value < 0) port.close(); else port.postMessage(value * 2); });
    });
    watch(worker, got);
    for (int i = 1; i <= 100; ++i) worker.postMessage(i);
    worker.postMessage(-1); runUntilIdle();
    CHECK(got.size() == 100 && got[0] == 2 && got[99] == 200);
}

static void failure() {
    order.clear(); std::vector<double> got;
    Numbers worker([](NumberPort& port) { port.fail("roto"); });
    watch(worker, got); runUntilIdle();
    CHECK(order == "online error:roto exit:1 ");
}

static ets::Task<void> sleeper(NumberPort& port) {
    for (;;) { co_await ets::sleep(2); port.postMessage(1); }
}
static ets::Task<void> idle(NumberPort&) { co_await ets::sleep(3600000); }
static ets::Task<void> terminateAfter(Numbers worker, double& code) { code = co_await worker.terminate(); }

static void terminate(bool busy) {
    order.clear(); std::vector<double> got; double code = -1;
    Numbers worker([busy](NumberPort& port) { auto task = busy ? sleeper(port) : idle(port); });
    watch(worker, got);
    std::this_thread::sleep_for(std::chrono::milliseconds(30));
    auto task = terminateAfter(worker, code); runUntilIdle();
    CHECK(code == 1);
    CHECK(order.find("exit:1") != std::string::npos);
}

static void terminateListening() {
    order.clear(); std::vector<double> got; double code = -1;
    Numbers worker([](NumberPort& port) { port.onMessage([](double) {}); });
    watch(worker, got);
    auto task = terminateAfter(worker, code); runUntilIdle();
    CHECK(code == 1);
}

// Dos workers solo pueden verse el uno al otro si corren a la vez.
static std::atomic<int> arrived{0};
static void parallel() {
    order.clear(); std::vector<double> got; arrived = 0; int ticks = 0;
    auto entry = [](NumberPort& port) {
        ++arrived;
        const auto limit = std::chrono::steady_clock::now() + std::chrono::seconds(10);
        while (arrived < 2 && std::chrono::steady_clock::now() < limit) {}
        std::this_thread::sleep_for(std::chrono::milliseconds(40));
        port.postMessage(arrived);
    };
    Numbers first(entry), second(entry);
    watch(first, got); watch(second, got);
    auto timer = ets::defaultEventLoop.startUserTimer([&ticks] { ++ticks; }, 5, true);
    while (got.size() < 2) { uv_run(ets::defaultEventLoop.raw_loop(), UV_RUN_ONCE); ets::defaultEventLoop.runOne(); }
    ets::defaultEventLoop.closeUserTimer(timer.get());
    runUntilIdle();
    CHECK(got[0] == 2 && got[1] == 2);
    CHECK(ticks > 2);
}

static void unreferenced() {
    double code = -1;
    Numbers worker([](NumberPort& port) { port.onMessage([](double) {}); });
    worker.unref(); runUntilIdle();  // vuelve aunque el worker siga escuchando
    auto task = terminateAfter(worker, code); runUntilIdle();
    CHECK(code == 1);
}

static void strings() {
    std::string got;
    Worker<std::string, std::string> worker([](ParentPort<std::string, std::string>& port) {
        port.onMessage([&port](std::string text) { port.postMessage("hola " + text); port.close(); });
    });
    worker.onMessage([&got](std::string text) { got = std::move(text); });
    worker.postMessage(std::string(1000, 'x')); runUntilIdle();
    CHECK(got.size() == 1005);
}

int main() {
    for (int round = 0; round < 5; ++round) {
        sums(); pingPong(); failure(); terminate(true); terminate(false); terminateListening(); unreferenced(); strings();
    }
    parallel();
    std::puts("workers ok");
    return 0;
}
