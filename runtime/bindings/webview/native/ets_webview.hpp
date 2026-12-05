// Frontera C++ de la binding webview: solo tipos de ETS.
#ifndef ESTATIC_WEBVIEW_HPP
#define ESTATIC_WEBVIEW_HPP
#include <functional>
#include <string>

namespace estatic_webview {
using Reply = std::function<void(const std::string&)>;
// Recibe la petición y responde cuando quiera, siempre en el hilo de la interfaz.
using Handler = std::function<void(std::string, std::string, Reply)>;
// Avanza una vez, sin bloquear, el bucle de eventos de quien usa respuestas diferidas.
using Pump = std::function<void()>;

void configure(const std::string& title, double width, double height, bool debug);
void addAssetChunk(const std::string& path, const std::string& base64);
bool serveDirectory(const std::string& directory);
void useUrl(const std::string& url);
void usePort(double port);
// Ficheros de una carpeta (rutas "/sub/f.js", ordenadas); vacío si no se puede leer.
std::string listFiles(const std::string& directory);
std::string fileBase64(const std::string& path);
bool writeFile(const std::string& path, const std::string& text);
std::string encodeBase64(const std::string& data);
void quit();
bool runWith(const Handler& handler, const Pump& pump);

// El callback de ETS puede ser cualquier invocable (name, payload) -> string.
template <class F> bool run(F handler) {
    return runWith([&handler](std::string name, std::string payload, Reply reply) { reply(handler(name, payload)); }, Pump());
}
}
#endif
