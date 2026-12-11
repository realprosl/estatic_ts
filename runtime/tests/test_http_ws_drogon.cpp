// Prueba de WebSocket sobre Drogon (#483): el servidor Drogon corre en un hilo y
// los clientes son httplib::ws::WebSocketClient. Requiere Drogon instalado
// (ver docs/http-limits.md); no forma parte de `npm test`.
#include "runtime/ets_http_drogon.hpp"
#include "runtime/external/httplib/httplib.h"

#include <atomic>
#include <chrono>
#include <cstdio>
#include <thread>

namespace {
int failures = 0;
void check(bool ok, const char* label) {
    if (ok) std::printf("  ok: %s\n", label);
    else { std::printf("  FAIL: %s\n", label); ++failures; }
}
bool waitFor(const std::function<bool()>& condition, int milliseconds = 3000) {
    for (int waited = 0; waited < milliseconds; waited += 10) {
        if (condition()) return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
    return condition();
}
}  // namespace

int main() {
    const int port = 18900 + static_cast<int>(::getpid() % 90);
    std::atomic<int> opened{0}, closed{0};
    std::atomic<double> lastId{0};
    std::string token, userHeader, pathParam;
    std::mutex seen;

    ets::Server server;
    server.get("/", [](const ets::HttpRequest&, ets::HttpResponse& res) { res.send("http ok"); });
    server.websocket(
        "/ws/:room",
        [&](double id) {
            std::lock_guard<std::mutex> lock(seen);
            ++opened; lastId = id;
            token = ets::ws_query(id, "token");
            userHeader = ets::ws_header(id, "X-User");
            pathParam = ets::ws_param(id, "room");
        },
        [](double id, std::string text) {
            if (text == "cerrar") { ets::ws_close(id); return; }
            ets::ws_send(id, "eco: " + text);
        },
        [&](double) { ++closed; });
    server.websocket("/fijo", nullptr, [](double id, std::string text) { ets::ws_send(id, "fijo: " + text); }, nullptr);

    std::thread listener([&] { server.listen("127.0.0.1", port); });
    {
        httplib::Client http("127.0.0.1", port);
        http.set_connection_timeout(1);
        for (int attempt = 0; attempt < 200; ++attempt) {
            if (auto r = http.Get("/")) break;
            std::this_thread::sleep_for(std::chrono::milliseconds(25));
        }
    }
    const std::string base = "ws://127.0.0.1:" + std::to_string(port);

    {
        httplib::ws::WebSocketClient client(base + "/ws/sala1?token=abc", {{"X-User", "ana"}});
        client.set_read_timeout(3);
        check(static_cast<bool>(client.connect()), "handshake");
        check(client.send("hola"), "send");
        std::string reply;
        check(client.read(reply) == httplib::ws::Text && reply == "eco: hola", "eco del servidor");
        check(waitFor([&] { return opened == 1; }), "onOpen se ejecuta");
        {
            std::lock_guard<std::mutex> lock(seen);
            check(token == "abc", "ws_query lee la query");
            check(userHeader == "ana", "ws_header lee la cabecera");
            check(pathParam == "sala1", "ws_param lee el parametro de ruta");
        }
        const double id = lastId;
        std::thread pusher([id] { ets::ws_send(id, "empujado"); });
        pusher.join();
        check(client.read(reply) == httplib::ws::Text && reply == "empujado", "ws_send desde otro hilo");
        check(ets::ws_count() == 1, "ws_count cuenta la conexion abierta");
        client.close();
    }
    check(waitFor([&] { return closed == 1; }), "onClose al cerrar el cliente");
    check(waitFor([] { return ets::ws_count() == 0; }), "la conexion sale del registro");
    check(!ets::ws_send(lastId, "x"), "ws_send a un id cerrado devuelve false");

    {
        httplib::ws::WebSocketClient client(base + "/ws/sala1");
        client.set_read_timeout(3);
        check(static_cast<bool>(client.connect()), "handshake (cierre del servidor)");
        client.send("cerrar");
        std::string reply;
        check(client.read(reply) == httplib::ws::Fail, "ws_close cierra la conexion");
    }
    check(waitFor([&] { return closed == 2; }), "onClose tras ws_close");

    {
        httplib::ws::WebSocketClient client(base + "/fijo");
        client.set_read_timeout(3);
        check(static_cast<bool>(client.connect()), "ruta fija: handshake");
        client.send("x");
        std::string reply;
        check(client.read(reply) == httplib::ws::Text && reply == "fijo: x", "ruta fija con handlers nulos de open/close");
        client.close();
    }

    {
        httplib::ws::WebSocketClient client(base + "/ws/x");
        client.set_read_timeout(3);
        check(static_cast<bool>(client.connect()), "handshake (binario)");
        client.send("\x01\x02", 2);
        std::string reply;
        check(client.read(reply) == httplib::ws::Fail, "un mensaje binario cierra la conexion");
    }

    {
        httplib::Client http("127.0.0.1", port);
        http.set_read_timeout(3);
        httplib::Headers headers = {{"Upgrade", "websocket"}, {"Connection", "Upgrade"},
                                    {"Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ=="},
                                    {"Sec-WebSocket-Version", "13"}, {"Origin", "http://evil.example"}};
        auto result = http.Get("/ws/x", headers);
        check(result && result->status == 403, "Origin ajeno devuelve 403");
        httplib::ws::WebSocketClient noOrigin(base + "/ws/x");
        noOrigin.set_read_timeout(3);
        check(static_cast<bool>(noOrigin.connect()), "sin Origin se acepta");
        noOrigin.close();
        auto page = http.Get("/");
        check(page && page->status == 200 && page->body == "http ok", "las rutas HTTP siguen funcionando");
    }

    // Difusion por ruta: llega a las conexiones de esa ruta y a ninguna otra.
    {
        httplib::ws::WebSocketClient a(base + "/ws/difusion"), b(base + "/ws/difusion"), other(base + "/ws/otra");
        a.set_read_timeout(3); b.set_read_timeout(3); other.set_read_timeout(1);
        check(static_cast<bool>(a.connect()) && static_cast<bool>(b.connect()) && static_cast<bool>(other.connect()), "tres conexiones para difundir");
        check(waitFor([] { return ets::ws_count() == 3; }), "tres conexiones registradas");
        check(ets::ws_broadcast("/ws/difusion", "para todos") == 2, "ws_broadcast cuenta las conexiones de la ruta");
        std::string reply;
        check(a.read(reply) == httplib::ws::Text && reply == "para todos", "la primera recibe la difusion");
        check(b.read(reply) == httplib::ws::Text && reply == "para todos", "la segunda recibe la difusion");
        check(other.read(reply) == httplib::ws::Timeout || other.read(reply) == httplib::ws::Fail, "otra ruta no la recibe");
        check(ets::ws_broadcast("", "a todas") == 3, "ws_broadcast con ruta vacia llega a todas");
        a.close(); b.close(); other.close();
    }
    check(waitFor([] { return ets::ws_count() == 0; }), "el registro queda vacio tras difundir");

    drogon::app().quit();
    listener.join();
    std::printf(failures == 0 ? "http-ws-drogon: ok\n" : "http-ws-drogon: %d fallos\n", failures);
    return failures == 0 ? 0 : 1;
}
