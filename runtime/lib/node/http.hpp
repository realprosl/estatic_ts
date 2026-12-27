// Sockets y fechas para node/http.ts, sobre la red asíncrona del runtime (libuv).
#pragma once
#include <arpa/inet.h>
#include <cerrno>
#include <ctime>
#include <netdb.h>
#include <netinet/in.h>
#include <string>
#include <sys/socket.h>
#include <vector>
#include "runtime/ets_net.hpp"
#include "runtime/lib/node/error.hpp"

namespace ets_node {

// Como en Node: sin host, en todas las direcciones (IPv6 e IPv4); el puerto 0 es uno libre.
inline ets::Result<ets::TcpListener> httpListen(double port, std::string host) {
    using R = ets::Result<ets::TcpListener>; const std::string shown = (host.empty() ? "::" : host) + ":" + std::to_string(static_cast<int>(port));
    addrinfo hints{}; hints.ai_family = host.empty() ? AF_INET6 : AF_UNSPEC; hints.ai_socktype = SOCK_STREAM; hints.ai_flags = AI_PASSIVE; int problem = EADDRNOTAVAIL;
    for (int attempt = 0; attempt < (host.empty() ? 2 : 1); ++attempt) {
        addrinfo* found = nullptr; if (attempt == 1) hints.ai_family = AF_INET;
        if (::getaddrinfo(host.empty() ? nullptr : host.c_str(), std::to_string(static_cast<int>(port)).c_str(), &hints, &found) != 0) { if (!host.empty()) return R::failure(pack("ENOTFOUND", 0, "getaddrinfo", "", "getaddrinfo ENOTFOUND " + host)); continue; }
        for (addrinfo* at = found; at; at = at->ai_next) {
            const int fd = ets::socketNonBlocking(at->ai_family, at->ai_socktype, at->ai_protocol); if (fd < 0) { problem = errno; continue; }
            int on = 1; ::setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &on, sizeof(on)); if (at->ai_family == AF_INET6 && host.empty()) { int off = 0; ::setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY, &off, sizeof(off)); }
            if (::bind(fd, at->ai_addr, at->ai_addrlen) == 0 && ::listen(fd, 511) == 0) { ::freeaddrinfo(found); return R::success(ets::TcpListener{fd}); }
            problem = errno; ::close(fd);
        }
        ::freeaddrinfo(found); if (problem == EADDRINUSE || problem == EACCES) break;
    }
    return R::failure(pack(errorCode(problem), problem, "listen", "", "listen " + errorCode(problem) + ": " + errorText(problem) + " " + shown));
}
inline std::vector<std::string> socketName(const sockaddr_storage& address) {
    char text[INET6_ADDRSTRLEN] = {}; int port = 0; const bool six = address.ss_family == AF_INET6;
    if (six) { const auto& a = reinterpret_cast<const sockaddr_in6&>(address); ::inet_ntop(AF_INET6, &a.sin6_addr, text, sizeof(text)); port = ntohs(a.sin6_port); }
    else { const auto& a = reinterpret_cast<const sockaddr_in&>(address); ::inet_ntop(AF_INET, &a.sin_addr, text, sizeof(text)); port = ntohs(a.sin_port); }
    return {text, six ? "IPv6" : "IPv4", std::to_string(port)};
}
inline std::vector<std::string> listenerAddress(ets::TcpListener listener) { sockaddr_storage address{}; socklen_t size = sizeof(address); ::getsockname(listener.fd(), reinterpret_cast<sockaddr*>(&address), &size); return socketName(address); }
inline std::vector<std::string> peerAddress(ets::TcpConnection connection) { sockaddr_storage address{}; socklen_t size = sizeof(address); if (::getpeername(connection.fd(), reinterpret_cast<sockaddr*>(&address), &size) != 0) return {"", "", "0"}; return socketName(address); }
// Corta la conexión sin cerrar el descriptor: quien esté leyendo se despierta con "".
inline void httpShutdown(ets::TcpConnection connection) { if (connection.valid()) ::shutdown(connection.fd(), SHUT_RDWR); }
// Comprueba sin consumir bytes si el peer cerró la conexión TCP (EOF o error).
inline bool httpPeerClosed(ets::TcpConnection connection) {
    if (!connection.valid()) return true;
    char peek = 0;
    const ssize_t got = ::recv(connection.fd(), &peek, 1, MSG_PEEK | MSG_DONTWAIT);
    if (got == 0) return true;
    if (got < 0) return errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR;
    return false;
}
inline std::string httpDate() { char text[64]; const std::time_t now = std::time(nullptr); std::tm parts{}; ::gmtime_r(&now, &parts); std::strftime(text, sizeof(text), "%a, %d %b %Y %H:%M:%S GMT", &parts); return text; }
// Un número en hexadecimal (tamaño de un chunk), o -1.
inline double fromHex(std::string text) { if (text.empty() || text.size() > 12) return -1; double value = 0; for (const char c : text) { const int digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; if (digit < 0) return -1; value = value * 16 + digit; } return value; }
inline std::string toHex(double value) { char text[32]; std::snprintf(text, sizeof(text), "%llx", static_cast<unsigned long long>(value)); return text; }

}  // namespace ets_node
