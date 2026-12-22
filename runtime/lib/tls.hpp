// Soporte en C++ de estatic:tls (#292): servidor y cliente TLS de runtime/ets_tls.hpp
// (OpenSSL sobre el bucle de eventos). Las esperas sin límite usan un plazo
// muy largo; la cancelación es la de un token vacío.
#pragma once
#include <csignal>
#include <string>
#include <sys/socket.h>
#include "runtime/ets_tls.hpp"
#include "runtime/lib/net.hpp"

namespace ets_tls_lib {
inline ets::Result<ets::TlsContext> context(std::string certificate, std::string key) { return ets::createTlsServer(certificate, key); }
inline ets::Task<ets::Result<ets::TlsConnection>> accept(ets::TcpListener listener, ets::TlsContext context, double timeout) {
    return ets::acceptTls(std::move(listener), std::move(context), timeout, ets::CancellationToken{});
}
inline ets::Task<ets::Result<std::string>> read(ets::TlsConnection connection, double bytes, double timeout) {
    return ets::readTls(std::move(connection), bytes, timeout, ets::CancellationToken{});
}
inline ets::Task<ets::Result<double>> write(ets::TlsConnection connection, std::string data, double timeout) {
    return ets::writeTls(std::move(connection), std::move(data), timeout, ets::CancellationToken{});
}
inline void close(ets::TlsConnection connection) { ets::closeTls(connection); }
inline ets::Result<ets::TlsContext> clientContext(std::string certificates, bool verify) { return ets::createTlsClient(certificates, verify); }
// TCP y handshake, con un solo plazo para los dos.
inline ets::Task<ets::Result<ets::TlsConnection>> connect(double port, std::string host, std::string serverName, ets::TlsContext context, double timeout) {
    using R = ets::Result<ets::TlsConnection>;
    // OpenSSL escribe con write(), que no admite MSG_NOSIGNAL: sin esto, escribir en
    // una conexión que el servidor ya cerró mataría el programa. Se respeta un manejador propio.
    struct sigaction current {};
    if (::sigaction(SIGPIPE, nullptr, &current) == 0 && current.sa_handler == SIG_DFL) ::signal(SIGPIPE, SIG_IGN);
    const auto start = std::chrono::steady_clock::now();
    const auto tcp = co_await ets_net_lib::connectUntil(port, host, timeout);
    if (!tcp.isOk()) co_return R::failure(tcp.error());
    const double used = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - start).count();
    co_return co_await ets::connectTls(tcp.value(), std::move(context), std::move(serverName), timeout - used, ets::CancellationToken{});
}
// Corta la conexión: quien esté leyendo se despierta con un error o "".
inline void shutdown(ets::TlsConnection connection) { if (connection.valid()) ::shutdown(connection.fd(), SHUT_RDWR); }
inline void closeListener(ets::TcpListener listener) { ets::closeTcp(listener); }
inline ets::Result<ets::TcpListener> listen(double port, std::string host) { return ets::listenTcp(host, port); }
}  // namespace ets_tls_lib
