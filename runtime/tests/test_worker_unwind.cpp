#include <cassert>
#include <chrono>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>
#include "runtime/ets_worker.hpp"

using namespace ets::workers;

static ets::Task<double> waitAndDrop(Worker<int, int> w) {
    co_return co_await w.terminate();
}

int main() {
    // 1. Worker con objetos en heap sobre la pila llamando parentPort.exit(7):
    // bajo ETS_EXCEPTIONS desenrolla la pila C++ sin fugas en LSan.
    int gotCode = -1;
    {
        Worker<int, int> w([](ParentPort<int, int>& port) {
            std::string bigOnStack(4096, 'X');
            std::vector<std::string> more(16, bigOnStack);
            (void)more;
            port.exit(7);
        });
        w.onExit([&gotCode](int code) { gotCode = code; });
        runUntilIdle();
    }
    assert(gotCode == 7);

    // 2. Worker terminado desde syncWait + corrutina Exited destruida antes de la salida:
    // ni fugas en la pila del worker ni punteros colgantes en waiters.
    int termCode = -1;
    {
        Worker<int, int> w([](ParentPort<int, int>& port) {
            std::string heapLocal(4096, 'Y');
            (void)heapLocal;
            ets::syncWait(ets::sleep(60000));
            port.postMessage(1);
        });
        w.onExit([&termCode](int code) { termCode = code; });
        std::this_thread::sleep_for(std::chrono::milliseconds(30));
        {
            auto abandoned = waitAndDrop(w);
            abandoned.start();
        }
        runUntilIdle();
    }
    assert(termCode == 1);
    std::puts("worker-unwind: OK");
    return 0;
}
