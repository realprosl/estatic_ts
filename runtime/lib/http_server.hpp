// Funciones del servidor HTTP comunes a estatic:http (cpp-httplib) y
// estatic:http/drogon (Drogon). Se incluye detrás de la cabecera del backend,
// que define ets::Server, ets::HttpRequest y ets::http_param/query/header.
#pragma once
#include <functional>
#include <string>

namespace ets_http_lib {
inline ets::Server createServer() { return ets::Server{}; }
inline std::string param(const ets::HttpRequest* request, std::string name) { return ets::http_param(*request, name); }
inline std::string query(const ets::HttpRequest* request, std::string name) { return ets::http_query(*request, name); }
inline std::string header(const ets::HttpRequest* request, std::string name) { return ets::http_header(*request, name); }

// WebSocket (#482, #483): la conexion es un id numerico. El servidor llega como
// constRef<Server> (el dialecto registra rutas sobre un `const server`).
inline void websocket(const ets::Server& server, std::string path,
                      std::function<void(double)> onOpen,
                      std::function<void(double, std::string)> onMessage,
                      std::function<void(double)> onClose) {
    const_cast<ets::Server&>(server).websocket(path, std::move(onOpen), std::move(onMessage), std::move(onClose));
}
inline bool wsSend(double id, std::string text) { return ets::ws_send(id, text); }
inline void wsClose(double id) { ets::ws_close(id); }
inline std::string wsPath(double id) { return ets::ws_path(id); }
inline std::string wsParam(double id, std::string name) { return ets::ws_param(id, name); }
inline std::string wsQuery(double id, std::string name) { return ets::ws_query(id, name); }
inline std::string wsHeader(double id, std::string name) { return ets::ws_header(id, name); }
inline double wsBroadcast(std::string path, std::string text) { return ets::ws_broadcast(path, text); }
inline double wsCount() { return ets::ws_count(); }
}  // namespace ets_http_lib
