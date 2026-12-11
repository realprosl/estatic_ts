// Prueba de WebSocket sobre cpp-httplib (#482): servidor real en loopback y
// clientes httplib::ws::WebSocketClient.
#include "runtime/ets_http_httplib.hpp"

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
bool waitFor(const std::function<bool()>& condition, int milliseconds = 2000) {
    for (int waited = 0; waited < milliseconds; waited += 10) {
        if (condition()) return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
    return condition();
}
}  // namespace

int main() {
    std::atomic<int> opened{0}, closed{0};
    std::atomic<double> lastId{0};
    std::string token, userHeader, pathParam;
    std::mutex seen;

    ets::HttplibServerLimits limits;
    limits.webSocketConnections = 3;
    ets::Server server(limits);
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

    auto running = std::move(server);
    const int port = running.impl().bind_to_any_port("127.0.0.1");
    if (port <= 0) { std::fputs("http-ws: no se puede abrir loopback\n", stderr); return 2; }
    std::thread listener([&] { running.impl().listen_after_bind(); });
    running.impl().wait_until_ready();
    const std::string base = "ws://127.0.0.1:" + std::to_string(port);

    // 1. Eco, query, cabecera y parametro de ruta.
    {
        httplib::ws::WebSocketClient client(base + "/ws/sala1?token=abc", {{"X-User", "ana"}});
        client.set_read_timeout(2);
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
        // 2. Enviar desde otro hilo por id, fuera del handler.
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

    // 3. El servidor cierra con ws_close.
    {
        httplib::ws::WebSocketClient client(base + "/ws/sala1");
        client.set_read_timeout(2);
        check(static_cast<bool>(client.connect()), "handshake (cierre del servidor)");
        client.send("cerrar");
        std::string reply;
        check(client.read(reply) == httplib::ws::Fail, "ws_close cierra la conexion");
    }
    check(waitFor([&] { return closed == 2; }), "onClose tras ws_close");

    // 4. Limite de conexiones (3): la cuarta se cierra por politica.
    {
        httplib::ws::WebSocketClient a(base + "/ws/x"), b(base + "/ws/x"), c(base + "/ws/x"), d(base + "/ws/x");
        a.set_read_timeout(2); b.set_read_timeout(2); c.set_read_timeout(2); d.set_read_timeout(2);
        check(static_cast<bool>(a.connect()) && static_cast<bool>(b.connect()) && static_cast<bool>(c.connect()), "tres conexiones caben");
        check(waitFor([] { return ets::ws_count() == 3; }), "tres conexiones registradas");
        check(static_cast<bool>(d.connect()), "la cuarta completa el handshake");
        std::string reply;
        check(d.read(reply) == httplib::ws::Fail, "la cuarta se cierra por el limite");
        a.close(); b.close(); c.close();
    }
    check(waitFor([] { return ets::ws_count() == 0; }), "el registro queda vacio");

    // 5. Un mensaje binario cierra la conexion.
    {
        httplib::ws::WebSocketClient client(base + "/ws/x");
        client.set_read_timeout(2);
        check(static_cast<bool>(client.connect()), "handshake (binario)");
        client.send("\x01\x02", 2);
        std::string reply;
        check(client.read(reply) == httplib::ws::Fail, "un mensaje binario cierra la conexion");
    }

    // 6. Origin ajeno: 403 antes del upgrade. Mismo origen y sin Origin: pasan.
    {
        auto handshake = [&](const char* origin) {
            httplib::Client http("127.0.0.1", port);
            http.set_read_timeout(2);
            httplib::Headers headers = {{"Upgrade", "websocket"}, {"Connection", "Upgrade"},
                                        {"Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ=="},
                                        {"Sec-WebSocket-Version", "13"}};
            if (origin) headers.emplace("Origin", origin);
            auto result = http.Get("/ws/x", headers);
            return result ? result->status : -1;
        };
        check(handshake("http://evil.example") == 403, "Origin ajeno devuelve 403");
        check(handshake("null") == 403, "Origin null devuelve 403");
        const std::string same = "http://127.0.0.1:" + std::to_string(port);
        httplib::ws::WebSocketClient sameOrigin(base + "/ws/x", {{"Origin", same}});
        sameOrigin.set_read_timeout(2);
        check(static_cast<bool>(sameOrigin.connect()), "mismo Origin se acepta");
        sameOrigin.close();
        httplib::ws::WebSocketClient noOrigin(base + "/ws/x");
        noOrigin.set_read_timeout(2);
        check(static_cast<bool>(noOrigin.connect()), "sin Origin se acepta");
        noOrigin.close();
    }
    {
        httplib::Client http("127.0.0.1", port);
        auto result = http.Get("/");
        check(result && result->status == 200 && result->body == "http ok", "las rutas HTTP siguen funcionando");
    }

    // Difusion por ruta: llega a las conexiones de esa ruta y a ninguna otra.
    {
        httplib::ws::WebSocketClient a(base + "/ws/difusion"), b(base + "/ws/difusion"), other(base + "/ws/otra");
        a.set_read_timeout(2); b.set_read_timeout(2); other.set_read_timeout(1);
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

    running.impl().stop();
    listener.join();
    std::printf(failures == 0 ? "http-ws: ok\n" : "http-ws: %d fallos\n", failures);
    return failures == 0 ? 0 : 1;
}
