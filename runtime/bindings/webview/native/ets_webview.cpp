#include "ets_webview.hpp"
#ifdef ESTATIC_WEBVIEW_WINDOW
#include <webview/webview.h>
#endif
#include <algorithm>
#include <arpa/inet.h>
#include <atomic>
#include <cerrno>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <map>
#include <memory>
#include <netinet/in.h>
#include <poll.h>
#include <random>
#include <sstream>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>
#include <vector>

namespace estatic_webview {
namespace {
namespace fs = std::filesystem;

struct Settings {
    std::string title = "Estatic", directory, url;
    int width = 900, height = 650, port = 0;
    bool debug = false;
} settings;
std::map<std::string, std::string> assets;
std::atomic<bool> stopping{false};
#ifdef ESTATIC_WEBVIEW_WINDOW
webview::webview* window = nullptr;
#endif

const char* alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

std::string decodeBase64(const std::string& text) {
    std::string out; int buffer = 0, bits = 0;
    for (char c : text) {
        const char* found = c ? std::char_traits<char>::find(alphabet, 64, c) : nullptr;
        if (!found) continue;
        buffer = ((buffer << 6) | static_cast<int>(found - alphabet)) & 0xFFFFFF; bits += 6;
        if (bits >= 8) { bits -= 8; out.push_back(static_cast<char>((buffer >> bits) & 0xFF)); }
    }
    return out;
}

std::string mime(const std::string& path) {
    static const std::map<std::string, std::string> types = {
        {".html", "text/html; charset=utf-8"}, {".js", "text/javascript"}, {".mjs", "text/javascript"},
        {".css", "text/css"}, {".json", "application/json"}, {".svg", "image/svg+xml"}, {".png", "image/png"},
        {".jpg", "image/jpeg"}, {".jpeg", "image/jpeg"}, {".gif", "image/gif"}, {".webp", "image/webp"},
        {".ico", "image/x-icon"}, {".woff", "font/woff"}, {".woff2", "font/woff2"}, {".ttf", "font/ttf"},
        {".wasm", "application/wasm"}, {".txt", "text/plain; charset=utf-8"}};
    auto found = types.find(fs::path(path).extension().string());
    return found == types.end() ? "application/octet-stream" : found->second;
}

bool read(const std::string& path, std::string& out) {
    if (settings.directory.empty()) {
        auto found = assets.find(path);
        if (found == assets.end()) return false;
        out = decodeBase64(found->second); return true;
    }
    const fs::path full = fs::path(settings.directory) / path.substr(1);
    std::error_code error;
    if (!fs::is_regular_file(full, error)) return false;
    std::ifstream file(full, std::ios::binary);
    if (!file) return false;
    std::ostringstream data; data << file.rdbuf(); out = data.str(); return true;
}

std::string randomToken() {
    std::random_device device; std::string token;
    for (int i = 0; i < 32; ++i) token.push_back(alphabet[device() % 62]);
    return token;
}

std::string response(const std::string& status, const std::string& type, const std::string& body) {
    return "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + std::to_string(body.size()) +
           "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n" + body;
}

std::string header(const std::string& head, std::string name) {
    std::string lower = head;
    std::transform(lower.begin(), lower.end(), lower.begin(), [](unsigned char c) { return std::tolower(c); });
    auto at = lower.find("\r\n" + name + ":");
    if (at == std::string::npos) return "";
    at += name.size() + 3;
    auto end = head.find("\r\n", at);
    std::string value = head.substr(at, end - at);
    value.erase(0, value.find_first_not_of(' '));
    return value;
}

struct Server {
    int listener = -1, port = 0;
    std::string token;
    const Handler* handler = nullptr;  // solo en modo navegador
    const Pump* pump = nullptr;

    bool open(int wanted) {
        listener = ::socket(AF_INET, SOCK_STREAM, 0);
        if (listener < 0) return false;
        int yes = 1; ::setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);
        sockaddr_in address{}; address.sin_family = AF_INET;
        address.sin_addr.s_addr = htonl(INADDR_LOOPBACK); address.sin_port = htons(static_cast<uint16_t>(wanted));
        socklen_t size = sizeof address;
        if (::bind(listener, reinterpret_cast<sockaddr*>(&address), size) != 0 || ::listen(listener, 32) != 0 ||
            ::getsockname(listener, reinterpret_cast<sockaddr*>(&address), &size) != 0) { ::close(listener); listener = -1; return false; }
        port = ntohs(address.sin_port); token = randomToken(); return true;
    }

    // Solo el modo navegador define window.estatic con fetch; en la ventana lo pone webview.
    std::string shim() const {
        return "<script>window.estatic=(n,p='')=>fetch('/__estatic',{method:'POST',headers:{'X-Estatic':'" + token +
               "','X-Name':encodeURIComponent(n)},body:p}).then(r=>{if(!r.ok)throw new Error(r.status);return r.text()});</script>";
    }

    static std::string unescape(const std::string& text) {
        std::string out;
        for (size_t i = 0; i < text.size(); ++i) {
            if (text[i] == '%' && i + 2 < text.size()) { out.push_back(static_cast<char>(std::strtol(text.substr(i + 1, 2).c_str(), nullptr, 16))); i += 2; }
            else out.push_back(text[i]);
        }
        return out;
    }

    // Devuelve "" si la respuesta llegará más tarde por `later`.
    std::string answer(const std::string& head, const std::string& body, const Reply& later) const {
        std::istringstream line(head); std::string method, target; line >> method >> target;
        // Contra DNS rebinding: solo se atiende a nuestra propia dirección.
        const std::string host = header(head, "host");
        if (host != "127.0.0.1:" + std::to_string(port) && host != "localhost:" + std::to_string(port)) return response("403 Forbidden", "text/plain", "host");
        target = unescape(target.substr(0, target.find_first_of("?#")));
        if (method == "POST" && target == "/__estatic") {
            if (!handler || header(head, "x-estatic") != token) return response("403 Forbidden", "text/plain", "token");
            (*handler)(unescape(header(head, "x-name")), body, later);
            return "";
        }
        if (method != "GET") return response("405 Method Not Allowed", "text/plain", "method");
        if (target.empty() || target[0] != '/' || target.find('\0') != std::string::npos) return response("400 Bad Request", "text/plain", "path");
        for (const auto& part : fs::path(target)) if (part == "..") return response("400 Bad Request", "text/plain", "path");
        if (target.back() == '/') target += "index.html";
        std::string data;
        if (!read(target, data)) {
            // Rutas del router de la SPA: sin extensión se sirve index.html.
            if (!fs::path(target).extension().empty() || !read("/index.html", data)) return response("404 Not Found", "text/plain", "404");
            target = "/index.html";
        }
        if (handler && mime(target).rfind("text/html", 0) == 0) {
            auto at = data.find("<head>");
            data.insert(at == std::string::npos ? 0 : at + 6, shim());
        }
        return response("200 OK", mime(target), data);
    }

    static void sendAll(int fd, const std::string& out) {
        size_t sent = 0;
        while (sent < out.size()) {
            const ssize_t n = ::send(fd, out.data() + sent, out.size() - sent, MSG_NOSIGNAL);
            if (n <= 0) break;
            sent += static_cast<size_t>(n);
        }
    }

    // Un solo hilo con poll: el callback de ETS nunca se ejecuta en paralelo.
    void serve() {
        struct Client { unsigned long id; int fd; std::string input; std::chrono::steady_clock::time_point since; bool waiting; };
        std::vector<Client> clients;
        // Respuestas listas; compartido para que una tarde (tras cerrar) no toque memoria muerta.
        auto replies = std::make_shared<std::map<unsigned long, std::string>>();
        unsigned long nextId = 1;
        auto flush = [&] {
            for (size_t i = clients.size(); i-- > 0;) {
                auto found = replies->find(clients[i].id);
                if (found == replies->end()) continue;
                sendAll(clients[i].fd, response("200 OK", "text/plain; charset=utf-8", found->second));
                replies->erase(found);
                ::close(clients[i].fd); clients.erase(clients.begin() + static_cast<long>(i));
            }
        };
        while (!stopping) {
            std::vector<pollfd> fds{{listener, POLLIN, 0}};
            bool waiting = false;
            // A un cliente en espera solo se le vigila el cierre.
            for (const auto& c : clients) { fds.push_back({c.fd, POLLIN, 0}); waiting = waiting || c.waiting; }
            if (::poll(fds.data(), fds.size(), waiting ? 4 : (pump && *pump ? 20 : 100)) < 0 && errno != EINTR) break;
            const auto now = std::chrono::steady_clock::now();
            for (size_t i = clients.size(); i-- > 0;) {
                Client& client = clients[i];
                bool done = !client.waiting && now - client.since > std::chrono::seconds(10);
                if (fds[i + 1].revents) {
                    char buffer[8192];
                    const ssize_t got = ::recv(client.fd, buffer, sizeof buffer, 0);
                    if (got <= 0) done = true;
                    else if (!client.waiting) {
                        std::string& in = client.input; in.append(buffer, static_cast<size_t>(got));
                        const auto end = in.find("\r\n\r\n");
                        if (in.size() > 2097152) done = true;
                        else if (end != std::string::npos) {
                            const std::string head = in.substr(0, end + 2);
                            const size_t length = std::strtoul(header(head, "content-length").c_str(), nullptr, 10);
                            if (length > 1048576) done = true;
                            else if (in.size() >= end + 4 + length) {
                                const unsigned long id = client.id;
                                std::weak_ptr<std::map<unsigned long, std::string>> target = replies;
                                client.waiting = true;
                                const std::string out = answer(head, in.substr(end + 4, length),
                                    [target, id](const std::string& text) { if (auto map = target.lock()) (*map)[id] = text; });
                                if (!out.empty()) { sendAll(client.fd, out); done = true; }
                            }
                        }
                    }
                }
                if (done) { replies->erase(client.id); ::close(client.fd); clients.erase(clients.begin() + static_cast<long>(i)); }
            }
            if (pump && *pump) (*pump)();
            flush();
            if (!stopping && (fds[0].revents & POLLIN)) {
                const int fd = ::accept(listener, nullptr, nullptr);
                if (fd >= 0) clients.push_back({nextId++, fd, "", now, false});
            }
        }
        flush();
        for (const auto& c : clients) ::close(c.fd);
        ::close(listener); listener = -1;
    }
};
}

void configure(const std::string& title, double width, double height, bool debug) {
    settings.title = title; settings.width = static_cast<int>(width); settings.height = static_cast<int>(height); settings.debug = debug;
}
void addAssetChunk(const std::string& path, const std::string& base64) { assets[path] += base64; }
bool serveDirectory(const std::string& directory) {
    std::error_code error;
    if (!fs::is_regular_file(fs::path(directory) / "index.html", error)) return false;
    settings.directory = directory; return true;
}
void useUrl(const std::string& url) { settings.url = url; }
void usePort(double port) { settings.port = static_cast<int>(port); }

std::string encodeBase64(const std::string& data) {
    std::string out; unsigned buffer = 0; int bits = 0;
    for (unsigned char c : data) {
        buffer = ((buffer << 8) | c) & 0xFFFFFF; bits += 8;
        while (bits >= 6) { bits -= 6; out.push_back(alphabet[(buffer >> bits) & 63]); }
    }
    if (bits > 0) out.push_back(alphabet[(buffer << (6 - bits)) & 63]);
    while (out.size() % 4) out.push_back('=');
    return out;
}

std::string listFiles(const std::string& directory) {
    std::error_code error; std::vector<std::string> found;
    for (fs::recursive_directory_iterator it(directory, error), end; !error && it != end; it.increment(error))
        if (it->is_regular_file(error)) found.push_back("/" + fs::relative(it->path(), directory, error).generic_string());
    if (error) return "";
    std::sort(found.begin(), found.end());
    std::string out;
    for (const auto& path : found) out += path + "\n";
    return out;
}
std::string fileBase64(const std::string& path) {
    std::ifstream file(path, std::ios::binary);
    if (!file) { std::fprintf(stderr, "webview: no se puede leer %s\n", path.c_str()); std::exit(1); }
    std::ostringstream data; data << file.rdbuf(); return encodeBase64(data.str());
}
bool writeFile(const std::string& path, const std::string& text) {
    std::ofstream file(path, std::ios::binary); file << text; file.close(); return !file.fail();
}

void quit() {
    stopping = true;
#ifdef ESTATIC_WEBVIEW_WINDOW
    if (window) window->terminate();
#endif
}

bool runWith(const Handler& handler, const Pump& pump) {
    stopping = false;
    std::string probe;
    if (settings.url.empty() && !read("/index.html", probe)) { std::fprintf(stderr, "webview: no hay index.html (embebido o en la carpeta)\n"); return false; }
    Server server;
    if (settings.url.empty() && !server.open(settings.port)) { std::fprintf(stderr, "webview: no se pudo abrir el servidor local\n"); return false; }
    const std::string url = settings.url.empty() ? "http://127.0.0.1:" + std::to_string(server.port) + "/" : settings.url;
#ifdef ESTATIC_WEBVIEW_WINDOW
    if (std::getenv("ESTATIC_WEBVIEW_BROWSER") == nullptr) {
        std::thread thread;
        if (settings.url.empty()) thread = std::thread([&server] { server.serve(); });
        bool ok = false;
        try {
            webview::webview view(settings.debug, nullptr);
            window = &view;
            view.set_title(settings.title);
            view.set_size(settings.width, settings.height, WEBVIEW_HINT_NONE);
            // Tras cerrar la ventana una respuesta tardía se descarta.
            auto alive = std::make_shared<webview::webview*>(&view);
            std::weak_ptr<webview::webview*> target = alive;
            view.bind("estatic", [&handler, target](const std::string& id, const std::string& request, void*) {
                const std::string name = webview::detail::json_parse(request, "", 0);
                const std::string payload = webview::detail::json_parse(request, "", 1);
                handler(name, payload, [target, id](const std::string& text) {
                    if (auto live = target.lock()) (*live)->resolve(id, 0, webview::detail::json_escape(text));
                });
            }, nullptr);
            // El bucle de Estatic avanza dentro del hilo de la interfaz.
            std::atomic<bool> closed{false};
            // Compartido: al destruir la vista GTK aún puede ejecutar un aviso pendiente.
            auto queued = std::make_shared<std::atomic<bool>>(false);
            std::thread ticker;
            if (pump) ticker = std::thread([&] {
                while (!closed) {
                    if (!queued->exchange(true)) view.dispatch([&pump, queued] { pump(); *queued = false; });
                    std::this_thread::sleep_for(std::chrono::milliseconds(8));
                }
            });
            view.navigate(url);
            ok = static_cast<bool>(view.run().ok());
            closed = true;
            if (ticker.joinable()) ticker.join();
            alive.reset();
        } catch (const std::exception& error) {
            std::fprintf(stderr, "webview: %s\n", error.what());
        }
        window = nullptr;
        stopping = true;
        if (thread.joinable()) thread.join();
        return ok;
    }
#endif
    if (!settings.url.empty()) { std::fprintf(stderr, "webview: useUrl necesita la ventana nativa\n"); return false; }
    server.handler = &handler;
    server.pump = &pump;
    std::printf("Abre %s\n", url.c_str()); std::fflush(stdout);
    server.serve();
    return true;
}
}
