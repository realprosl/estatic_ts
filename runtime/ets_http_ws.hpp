// runtime/ets_http_ws.hpp — Registro de conexiones WebSocket (#482, #483).
//
// Neutral respecto al backend: lo comparten cpp-httplib (ets_http_httplib.hpp)
// y Drogon (ets_http_drogon.hpp). Cada conexión abierta recibe un id numérico
// (el dialecto no tiene un tipo WebSocket, así que la conexión es un `number`)
// y queda en un registro global, de modo que se puede enviar o cerrar desde
// cualquier hilo y fuera del handler (difusión, empujar diagnósticos...).
//
// Concurrencia: cada WsConnection protege su emisor con un mutex y un
// indicador `alive`. Cuando el backend da la conexión por terminada llama a
// detach(): a partir de ahí send() devuelve false y nunca toca un objeto del
// backend ya destruido.

#pragma once

#include <atomic>
#include <cctype>
#include <cstddef>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

namespace ets {

using WsOpenHandler = std::function<void(double)>;
using WsMessageHandler = std::function<void(double, std::string)>;
using WsCloseHandler = std::function<void(double)>;

inline std::string wsLowerCase(std::string text) {
    for (auto& c : text) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return text;
}

class WsConnection {
public:
    using Sender = std::function<bool(const std::string&)>;
    using Closer = std::function<void()>;

    WsConnection(double id, std::string path,
                 std::map<std::string, std::string> params,
                 std::map<std::string, std::string> query,
                 std::map<std::string, std::string> headers)
        : id_(id), path_(std::move(path)), params_(std::move(params)),
          query_(std::move(query)), headers_(std::move(headers)) {}

    double id() const { return id_; }
    const std::string& path() const { return path_; }
    std::string param(const std::string& name) const { return lookup(params_, name); }
    std::string query(const std::string& name) const { return lookup(query_, name); }
    std::string header(const std::string& name) const { return lookup(headers_, wsLowerCase(name)); }

    // El backend engancha cómo enviar y cerrar cuando la conexión ya está abierta.
    void attach(Sender sender, Closer closer) {
        std::lock_guard<std::mutex> lock(mutex_);
        sender_ = std::move(sender);
        closer_ = std::move(closer);
        alive_ = true;
    }
    // El backend avisa de que la conexión terminó: nada más se envía por ella.
    void detach() {
        std::lock_guard<std::mutex> lock(mutex_);
        alive_ = false;
        sender_ = nullptr;
        closer_ = nullptr;
    }
    bool alive() const {
        std::lock_guard<std::mutex> lock(mutex_);
        return alive_;
    }
    bool send(const std::string& text) {
        std::lock_guard<std::mutex> lock(mutex_);
        if (!alive_ || !sender_) return false;
        return sender_(text);
    }
    void close() {
        std::lock_guard<std::mutex> lock(mutex_);
        if (!alive_ || !closer_) return;
        closer_();
    }

private:
    static std::string lookup(const std::map<std::string, std::string>& values, const std::string& name) {
        const auto it = values.find(name);
        return it == values.end() ? std::string() : it->second;
    }

    double id_;
    std::string path_;
    std::map<std::string, std::string> params_;
    std::map<std::string, std::string> query_;
    std::map<std::string, std::string> headers_;  // claves en minúsculas
    mutable std::mutex mutex_;
    bool alive_ = false;
    Sender sender_;
    Closer closer_;
};

class WsRegistry {
public:
    static WsRegistry& instance() {
        static WsRegistry registry;
        return registry;
    }
    double allocate() { return static_cast<double>(next_.fetch_add(1) + 1); }
    void add(std::shared_ptr<WsConnection> connection) {
        std::lock_guard<std::mutex> lock(mutex_);
        const double id = connection->id();
        connections_[id] = std::move(connection);
    }
    void remove(double id) {
        std::lock_guard<std::mutex> lock(mutex_);
        connections_.erase(id);
    }
    std::shared_ptr<WsConnection> find(double id) {
        std::lock_guard<std::mutex> lock(mutex_);
        const auto it = connections_.find(id);
        return it == connections_.end() ? nullptr : it->second;
    }
    std::size_t size() {
        std::lock_guard<std::mutex> lock(mutex_);
        return connections_.size();
    }
    // Copia de las conexiones abiertas (para enviar sin retener el mutex del registro).
    std::vector<std::shared_ptr<WsConnection>> snapshot() {
        std::lock_guard<std::mutex> lock(mutex_);
        std::vector<std::shared_ptr<WsConnection>> all;
        all.reserve(connections_.size());
        for (const auto& kv : connections_) all.push_back(kv.second);
        return all;
    }

private:
    WsRegistry() = default;
    std::atomic<unsigned long long> next_{0};
    std::mutex mutex_;
    std::unordered_map<double, std::shared_ptr<WsConnection>> connections_;
};

// Acceso desde el dialecto (ver runtime/lib/http_server.hpp). Un id que ya no
// existe (la conexión se cerró) no es un error: send devuelve false y el resto
// devuelve cadena vacía.
inline bool ws_send(double id, const std::string& text) {
    const auto connection = WsRegistry::instance().find(id);
    return connection && connection->send(text);
}
inline void ws_close(double id) {
    if (const auto connection = WsRegistry::instance().find(id)) connection->close();
}
inline std::string ws_path(double id) {
    const auto connection = WsRegistry::instance().find(id);
    return connection ? connection->path() : std::string();
}
inline std::string ws_param(double id, const std::string& name) {
    const auto connection = WsRegistry::instance().find(id);
    return connection ? connection->param(name) : std::string();
}
inline std::string ws_query(double id, const std::string& name) {
    const auto connection = WsRegistry::instance().find(id);
    return connection ? connection->query(name) : std::string();
}
inline std::string ws_header(double id, const std::string& name) {
    const auto connection = WsRegistry::instance().find(id);
    return connection ? connection->header(name) : std::string();
}
// Envia `text` a cada conexion abierta cuya ruta de peticion sea `path` (""
// = todas) y devuelve cuantas lo recibieron. Es la forma segura de difundir:
// los callbacks del dialecto pueden correr a la vez en hilos distintos, asi que
// una lista de ids compartida entre ellos no estaria protegida.
inline double ws_broadcast(const std::string& path, const std::string& text) {
    double reached = 0;
    for (const auto& connection : WsRegistry::instance().snapshot()) {
        if (!path.empty() && connection->path() != path) continue;
        if (connection->send(text)) reached += 1;
    }
    return reached;
}
inline double ws_count() { return static_cast<double>(WsRegistry::instance().size()); }

// Comprobación de origen del handshake (la usan los dos backends): un
// navegador envía siempre `Origin`; si su host:puerto no coincide con `Host`,
// la página que abre el WebSocket es de otro origen y se rechaza. Un cliente
// sin `Origin` (no es un navegador) pasa. Esto no sustituye a un token: ver
// docs/http-limits.md.
inline bool ws_origin_allowed(const std::string& origin, const std::string& host) {
    if (origin.empty()) return true;
    if (origin == "null") return false;
    const auto scheme = origin.find("://");
    if (scheme == std::string::npos) return false;
    return wsLowerCase(origin.substr(scheme + 3)) == wsLowerCase(host);
}

}  // namespace ets
