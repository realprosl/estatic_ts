// runtime/ets_http_httplib.hpp — Servidor HTTP/1.1 sobre cpp-httplib.
//
// cpp-httplib es una libreria C++11 header-only que implementa HTTP/1.1
// server + client. La vendoreamos en runtime/external/httplib/httplib.h
// y la usamos como **backend default** del dialecto (cuando el usuario
// no anade el decorator @cpp_drogon). El backend Drogon (alto
// rendimiento) vive en runtime/ets_http_drogon.hpp.
//
// API del dialecto: compartida con el backend Drogon.
// Internamente traduce cada handler a un svr.Get/Post/... de cpp-httplib
// con un adapter entre la HttpRequest/HttpResponse del dialecto y la
// httplib::Request/Response de la lib.
//
// Compilacion:
//   g++ -std=c++20 -I. programa.cpp \
//       runtime/external/httplib/httplib.cc \
//       -lpthread -o programa
//
// HTTPS (opcional):
//   Define CPPHTTPLIB_OPENSSL_SUPPORT antes del include y anade
//   -lssl -lcrypto al link. Ver runtime/ets_http_httplib_tls.hpp
//   (en un PR aparte) para una API que active TLS segun el decorator
//   del dialecto.

#pragma once

// Antes de incluir httplib, garantizamos que split-compile funciona
// correctamente cuando el usuario nos usa header-only sin definir la
// macro: usamos la propia macro de la lib (HTTPLIB_DETAIL_NS_BEGIN)
// para auto-detectar. En este caso, dado que el runner e2e linka
// httplib.cc, este header no emite codigo; solo declaraciones.
#include "external/httplib/httplib.h"
#include "ets_http_ws.hpp"

#include <atomic>
#include <cctype>
#include <cstddef>
#include <cstdint>
#include <ctime>
#include <cstdlib>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <regex>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>
namespace ets {

// Limites por servidor. La API actual del dialecto usa estos defaults;
// integraciones C++ pueden pasar una configuracion al constructor.
// Los ceros se rechazan: en httplib algunos significan "sin limite".
struct HttplibServerLimits {
    std::size_t workers = 8;
    std::size_t queuedConnections = 128;
    std::size_t bodyBytes = 1024 * 1024;
    time_t readTimeoutSeconds = 5;
    time_t writeTimeoutSeconds = 5;
    time_t keepAliveTimeoutSeconds = 2;
    std::size_t keepAliveRequests = 100;
    // Conexiones WebSocket simultaneas. En cpp-httplib cada una ocupa un worker
    // mientras esta abierta: el limite debe quedar por debajo de `workers`
    // para que el servidor siga atendiendo peticiones HTTP normales.
    std::size_t webSocketConnections = 4;

    bool valid() const noexcept {
        return workers > 0 && queuedConnections > 0 && bodyBytes > 0 &&
            readTimeoutSeconds > 0 && writeTimeoutSeconds > 0 &&
            keepAliveTimeoutSeconds > 0 && keepAliveRequests > 0 &&
            webSocketConnections > 0;
    }
};

// ----------------------------------------------------------------------------
// HttpRequest — datos del request HTTP pre-parseados. Identica a la del
// backend V28, para que el dialecto no note la diferencia.
// ----------------------------------------------------------------------------
struct HttpRequest {
    std::string method;                                  // "GET", "POST", ...
    std::string path;                                    // "/api/users"
    std::string rawQuery;                                // "id=42&name=alice"
    std::map<std::string, std::string> params;           // path params
    std::map<std::string, std::string> query;            // query string
    std::map<std::string, std::string> headers;          // lowercase keys
    std::string body;
};

// ----------------------------------------------------------------------------
// HttpResponse — builder encadenable. Identica a la del backend V28.
// ----------------------------------------------------------------------------
class HttpResponse {
public:
    HttpResponse() = default;

    HttpResponse& status(int code) { status_ = code; return *this; }
    HttpResponse& header(const std::string& name, const std::string& value) {
        std::string lower = name;
        for (auto& c : lower) c = static_cast<char>(::tolower(static_cast<unsigned char>(c)));
        headers_[lower] = value;
        return *this;
    }
    HttpResponse& send(const std::string& body) {
        body_ = body;
        if (headers_.find("content-type") == headers_.end()) {
            header("Content-Type", "text/plain; charset=utf-8");
        }
        return *this;
    }
    HttpResponse& json(const std::string& jsonString) {
        body_ = jsonString;
        if (headers_.find("content-type") == headers_.end()) {
            header("Content-Type", "application/json");
        }
        return *this;
    }

    int status_code() const { return status_; }
    const std::string& body_str() const { return body_; }
    const std::map<std::string, std::string>& headers_map() const { return headers_; }

private:
    int status_ = 200;
    std::string body_;
    std::map<std::string, std::string> headers_;
};

// ----------------------------------------------------------------------------
// Server — clase con API express-style. Envuelve httplib::Server.
// Se llama `Server` (no `Server`) para que el codegen del dialecto
// (que mapea "Server" -> "ets::Server" en cpp-types) no necesite cambios.
//
// httplib::Server NO es copiable (su threadpool interno no lo permite),
// asi que lo mantenemos en un unique_ptr para que `ets::Server` tampoco
// lo sea implicitamente, pero el codegen (que emite `server = Server()`)
// pueda asignar moviendolo. Constructor por defecto -> heap alloc.
// ----------------------------------------------------------------------------
class Server {
public:
    Server() : Server(HttplibServerLimits{}) {}
    explicit Server(const HttplibServerLimits& limits)
        : impl_(std::make_unique<httplib::Server>()) {
        if (!limits.valid()) std::abort();
        // En la version vendoreada: ThreadPool(base, max, queued). Base=max
        // evita crecimiento dinamico de threads; queued limita sockets pendientes.
        impl_->new_task_queue = [limits] {
            return new httplib::ThreadPool(
                limits.workers, limits.workers, limits.queuedConnections);
        };
        impl_->set_payload_max_length(limits.bodyBytes);
        impl_->set_read_timeout(limits.readTimeoutSeconds);
        impl_->set_write_timeout(limits.writeTimeoutSeconds);
        impl_->set_keep_alive_timeout(limits.keepAliveTimeoutSeconds);
        impl_->set_keep_alive_max_count(limits.keepAliveRequests);
        webSocketLimit_ = limits.webSocketConnections;
    }
    ~Server() = default;
    Server(Server&& other) noexcept = default;
    Server& operator=(Server&& other) noexcept = default;
    Server(const Server&) = delete;
    Server& operator=(const Server&) = delete;

    // GET / POST / PUT / PATCH / DELETE con handler estilo express.
    using RouteHandler = std::function<void(const HttpRequest&, HttpResponse&)>;

    Server& get(const std::string& path, RouteHandler handler) {
        registerRoute("GET", path, std::move(handler));
        return *this;
    }
    Server& post(const std::string& path, RouteHandler handler) {
        registerRoute("POST", path, std::move(handler));
        return *this;
    }
    Server& put(const std::string& path, RouteHandler handler) {
        registerRoute("PUT", path, std::move(handler));
        return *this;
    }
    Server& patch(const std::string& path, RouteHandler handler) {
        registerRoute("PATCH", path, std::move(handler));
        return *this;
    }
    Server& del(const std::string& path, RouteHandler handler) {
        registerRoute("DELETE", path, std::move(handler));
        return *this;
    }

    // WebSocket (#482): registra open/message/close para `path` (admite :params).
    // Cada conexion recibe un id numerico; se envia y se cierra con
    // ets::ws_send / ets::ws_close (runtime/ets_http_ws.hpp), desde cualquier
    // hilo. Solo mensajes de texto: un mensaje binario cierra la conexion (1003).
    // El handshake rechaza (403) un Origin que no coincide con Host, y mas
    // conexiones que el limite cierran con 1008 (politica).
    Server& websocket(const std::string& path, WsOpenHandler onOpen,
                      WsMessageHandler onMessage, WsCloseHandler onClose) {
        ensureOriginGuard();
        std::vector<std::string> names;
        const std::string regex = pathToRegex(path, &names);
        auto active = webSocketActive_;
        auto dispatchMutex = dispatchMutex_;
        const std::size_t limit = webSocketLimit_;
        impl_->WebSocket(regex, [=](const httplib::Request& req, httplib::ws::WebSocket& ws) {
            serveWebSocket(req, ws, names, active, dispatchMutex, limit, onOpen, onMessage, onClose);
        });
        return *this;
    }

    // Arranca el server en host:port. Bloquea hasta SIGINT.
    void listen(int port) { listen("0.0.0.0", port); }
    void listen(const std::string& host, int port) {
        impl_->listen(host.c_str(), port);
    }

    // Acceso al impl para tests / integracion.
    httplib::Server& impl() { return *impl_; }

private:
    // Antes del upgrade (cpp-httplib lo llama antes de cambiar de protocolo),
    // rechaza con 403 un handshake cuyo Origin no coincide con Host.
    void ensureOriginGuard() {
        if (originGuard_) return;
        originGuard_ = true;
        impl_->set_pre_routing_handler([](const httplib::Request& req, httplib::Response& res) {
            if (wsLowerCase(req.get_header_value("Upgrade")) != "websocket") {
                return httplib::Server::HandlerResponse::Unhandled;
            }
            if (ws_origin_allowed(req.get_header_value("Origin"), req.get_header_value("Host"))) {
                return httplib::Server::HandlerResponse::Unhandled;
            }
            res.status = 403;
            res.set_content("origen no permitido", "text/plain");
            return httplib::Server::HandlerResponse::Handled;
        });
    }

    static void serveWebSocket(const httplib::Request& req, httplib::ws::WebSocket& ws,
                               const std::vector<std::string>& names,
                               const std::shared_ptr<std::atomic<std::size_t>>& active,
                               const std::shared_ptr<std::mutex>& dispatchMutex,
                               std::size_t limit, const WsOpenHandler& onOpen,
                               const WsMessageHandler& onMessage, const WsCloseHandler& onClose) {
        if (active->fetch_add(1) >= limit) {
            active->fetch_sub(1);
            ws.close(httplib::ws::CloseStatus::PolicyViolation, "demasiadas conexiones");
            return;
        }
        std::map<std::string, std::string> params, query, headers;
        for (std::size_t i = 0; i < names.size() && i + 1 < req.matches.size(); ++i) {
            params[names[i]] = req.matches[i + 1].str();
        }
        for (const auto& kv : req.params) query.emplace(kv.first, kv.second);
        for (const auto& kv : req.headers) headers[wsLowerCase(kv.first)] = kv.second;
        auto& registry = WsRegistry::instance();
        auto connection = std::make_shared<WsConnection>(registry.allocate(), req.path,
                                                         std::move(params), std::move(query), std::move(headers));
        const double id = connection->id();
        connection->attach(
            [&ws](const std::string& text) { return ws.send(text); },
            [&ws]() { ws.close(httplib::ws::CloseStatus::Normal); });
        registry.add(connection);
        if (onOpen) {
            std::lock_guard<std::mutex> lock(*dispatchMutex);
            onOpen(id);
        }
        std::string message;
        while (ws.is_open()) {
            const auto result = ws.read(message);
            if (result == httplib::ws::Fail) break;
            if (result == httplib::ws::Timeout) continue;
            if (result == httplib::ws::Binary) {
                ws.close(httplib::ws::CloseStatus::UnsupportedData, "solo texto");
                break;
            }
            if (onMessage) {
                std::lock_guard<std::mutex> lock(*dispatchMutex);
                onMessage(id, std::move(message));
            }
            message.clear();
        }
        connection->detach();
        registry.remove(id);
        if (onClose) {
            std::lock_guard<std::mutex> lock(*dispatchMutex);
            onClose(id);
        }
        active->fetch_sub(1);
    }

    // Convierte el patron del dialecto (`/users/:id`) a regex de cpp-httplib
    // (`/users/([^/]+)`) y registra los nombres de path params para extraer
    // despues del match.
    void registerRoute(const std::string& method,
                       const std::string& path,
                       RouteHandler handler) {
        std::vector<std::string> names;
        std::string regex = pathToRegex(path, &names);
        auto methodLower = method;
        for (auto& c : methodLower) c = ::tolower(c);

        // Captura por valor: cada handler se queda con su propia lista
        // de param names.
        auto h = std::move(handler);
        auto dispatchMutex = dispatchMutex_;

        if (methodLower == "get") {
            impl_->Get(regex, [h, names, dispatchMutex](const httplib::Request& req, httplib::Response& res) {
                invokeHandler("GET", req, res, h, names, dispatchMutex);
            });
        } else if (methodLower == "post") {
            impl_->Post(regex, [h, names, dispatchMutex](const httplib::Request& req, httplib::Response& res) {
                invokeHandler("POST", req, res, h, names, dispatchMutex);
            });
        } else if (methodLower == "put") {
            impl_->Put(regex, [h, names, dispatchMutex](const httplib::Request& req, httplib::Response& res) {
                invokeHandler("PUT", req, res, h, names, dispatchMutex);
            });
        } else if (methodLower == "patch") {
            impl_->Patch(regex, [h, names, dispatchMutex](const httplib::Request& req, httplib::Response& res) {
                invokeHandler("PATCH", req, res, h, names, dispatchMutex);
            });
        } else if (methodLower == "delete") {
            impl_->Delete(regex, [h, names, dispatchMutex](const httplib::Request& req, httplib::Response& res) {
                invokeHandler("DELETE", req, res, h, names, dispatchMutex);
            });
        }
    }

    static void invokeHandler(const std::string& method,
                              const httplib::Request& httpreq,
                              httplib::Response& httpres,
                              const RouteHandler& h,
                              const std::vector<std::string>& paramNames,
                              const std::shared_ptr<std::mutex>& dispatchMutex) {
        // Adaptador httplib::Request -> HttpRequest.
        HttpRequest req;
        req.method = method;
        // cpp-httplib separa path/query en `path` y `params`. `path` ya
        // viene sin query string.
        req.path = httpreq.path;
        // Reconstruimos rawQuery a partir de httpreq.params para que el
        // dialecto siga teniendo el string original.
        if (!httpreq.params.empty()) {
            std::string q;
            bool first = true;
            for (const auto& kv : httpreq.params) {
                if (!first) q += "&";
                q += urlEncode(kv.first) + "=" + urlEncode(kv.second);
                first = false;
            }
            req.rawQuery = q;
        }
        // Path params (capturados por el regex del routing).
        for (std::size_t i = 0; i < paramNames.size() && i + 1 < httpreq.matches.size(); ++i) {
            req.params[paramNames[i]] = httpreq.matches[i + 1].str();
        }
        // Query params (cpp-httplib ya los parseo).
        for (const auto& kv : httpreq.params) {
            req.query.emplace(kv.first, kv.second);
        }
        // Headers (lowercase keys)
        for (const auto& kv : httpreq.headers) {
            std::string lower = kv.first;
            for (auto& c : lower) c = static_cast<char>(::tolower(static_cast<unsigned char>(c)));
            req.headers[lower] = kv.second;
        }
        req.body = httpreq.body;

        // Invoca el handler serializado por servidor para evitar data races
        // sobre estado de módulo compartido entre los hilos worker de httplib.
        HttpResponse res;
        {
            std::lock_guard<std::mutex> lock(*dispatchMutex);
            h(req, res);
        }

        // Adaptador HttpResponse -> httplib::Response.
        httpres.status = res.status_code();
        for (const auto& kv : res.headers_map()) {
            httpres.set_header(kv.first, kv.second);
        }
        httpres.body = res.body_str();
    }

    // Convierte `/users/:id/posts/:postId` -> `/users/([^/]+)/posts/([^/]+)`.
    // Los nombres (`:id`, `:postId`) se devuelven en `paramNames` en orden.
    static std::string pathToRegex(const std::string& path,
                                   std::vector<std::string>* paramNames) {
        std::string out = "^";
        for (std::size_t i = 0; i < path.size(); ++i) {
            if (path[i] == ':' && i + 1 < path.size() && path[i + 1] != '/') {
                std::size_t end = i + 1;
                while (end < path.size() && path[end] != '/') ++end;
                paramNames->push_back(path.substr(i + 1, end - i - 1));
                out += "([^/]+)";
                i = end - 1;
            } else {
                // Escapa metacaracteres de regex.
                if (std::string(".+*?()[]{}|^$\\").find(path[i]) != std::string::npos) {
                    out.push_back('\\');
                }
                out.push_back(path[i]);
            }
        }
        out += "$";
        return out;
    }

    static std::string urlDecode(const std::string& s) {
        std::string out;
        out.reserve(s.size());
        for (std::size_t i = 0; i < s.size(); ++i) {
            if (s[i] == '%' && i + 2 < s.size()) {
                auto hex = [](char c) -> int {
                    if (c >= '0' && c <= '9') return c - '0';
                    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
                    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
                    return -1;
                };
                const int hi = hex(s[i + 1]);
                const int lo = hex(s[i + 2]);
                if (hi >= 0 && lo >= 0) {
                    out.push_back(static_cast<char>((hi << 4) | lo));
                    i += 2;
                    continue;
                }
            }
            if (s[i] == '+') out.push_back(' ');
            else out.push_back(s[i]);
        }
        return out;
    }

    static std::string urlEncode(const std::string& s) {
        std::string out;
        out.reserve(s.size());
        for (unsigned char c : s) {
            if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
                (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.' || c == '~') {
                out.push_back(static_cast<char>(c));
            } else {
                static const char hex[] = "0123456789ABCDEF";
                out.push_back('%');
                out.push_back(hex[c >> 4]);
                out.push_back(hex[c & 0xF]);
            }
        }
        return out;
    }

    std::unique_ptr<httplib::Server> impl_;
    std::shared_ptr<std::mutex> dispatchMutex_ = std::make_shared<std::mutex>();
    std::shared_ptr<std::atomic<std::size_t>> webSocketActive_ = std::make_shared<std::atomic<std::size_t>>(0);
    std::size_t webSocketLimit_ = 4;
    bool originGuard_ = false;
};

// ----------------------------------------------------------------------------
// Helpers expuestos al dialecto via `http.param(req, name)` etc.
// Mantienen la misma firma que la version V28 para que el codegen no
// necesite cambiar.
// ----------------------------------------------------------------------------
inline std::string http_param(const HttpRequest& req, const std::string& name) {
    const auto it = req.params.find(name);
    return it == req.params.end() ? std::string() : it->second;
}

inline std::string http_query(const HttpRequest& req, const std::string& name) {
    const auto it = req.query.find(name);
    return it == req.query.end() ? std::string() : it->second;
}

inline std::string http_header(const HttpRequest& req, const std::string& name) {
    std::string lower = name;
    for (auto& c : lower) c = static_cast<char>(::tolower(static_cast<unsigned char>(c)));
    const auto it = req.headers.find(lower);
    return it == req.headers.end() ? std::string() : it->second;
}

}  // namespace ets
