// Verifica que destruir una corrutina connectTls suspendida en co_await libera SSL* (sin fugas en LSan).
#include "runtime/ets_tls.hpp"
#include <cassert>
#include <cstdio>
#include <sys/socket.h>
#include <unistd.h>

int main() {
    auto clientContext = ets::createTlsClient("", false);
    assert(clientContext.isOk());

    int fds[2] = {-1, -1};
    assert(::socketpair(AF_UNIX, SOCK_STREAM | SOCK_NONBLOCK, 0, fds) == 0);

    ets::CancellationSource source;
    {
        ets::TcpConnection connection(fds[0]);
        auto task = ets::connectTls(connection, clientContext.value(), "localhost", 5000.0, source.token());
        // Arrancamos la corrutina: crea SSL*, intenta SSL_connect -> WANT_READ y se suspende en co_await.
        auto handle = task.release();
        handle.resume();
        assert(!handle.done());
        // Destruimos el frame suspendido (simulando abandono / terminación temprana):
        // el unique_ptr<SSL> en el frame debe liberar SSL* sin fugas.
        handle.destroy();
    }
    ::close(fds[1]);
    std::puts("tls-cancel: OK");
    return 0;
}
