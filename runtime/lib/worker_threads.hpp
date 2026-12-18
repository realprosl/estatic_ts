// Soporte en C++ de estatic:worker_threads (#445): clonado de mensajes y enlace con el
// motor (runtime/ets_worker.hpp). Un mensaje cruza de hilo como bytes: nunca se comparte
// memoria, y emisor y receptor pueden declarar el tipo en ficheros distintos.
#pragma once
#include <atomic>
#include <cstring>
#include <map>
#include "runtime/ets_async.hpp"
#include "runtime/ets_worker.hpp"
#include "runtime/lib/json.hpp"

namespace ets_worker_lib {

using namespace ets_jsonlib;

// Etiquetas: d número, i entero, D lista de números seguidos, b, s, a lista, m Map, t Set, o registro, u undefined.
inline void raw(std::string& out, const void* data, std::size_t size) { out.append(static_cast<const char*>(data), size); }
inline void count(std::string& out, std::size_t value) { const std::uint64_t n = value; raw(out, &n, sizeof n); }
inline void text(std::string& out, const std::string& value) { count(out, value.size()); out += value; }

template<class T> void encode(std::string& out, const T& value) {
    using V = std::remove_cvref_t<T>;
    if constexpr (is_slot<V>::value) encode(out, value.get());
    else if constexpr (std::is_same_v<V, bool>) { out += 'b'; out += value ? '1' : '0'; }
    else if constexpr (std::is_integral_v<V> || std::is_enum_v<V>) { out += 'i'; const std::int64_t n = static_cast<std::int64_t>(value); raw(out, &n, sizeof n); }
    else if constexpr (std::is_floating_point_v<V>) { out += 'd'; const double n = value; raw(out, &n, sizeof n); }
    else if constexpr (std::is_same_v<V, std::string>) { out += 's'; text(out, value); }
    else if constexpr (std::is_same_v<V, ets_json_value>) { out += 's'; Layout layout; std::string json; writeValue(json, value, layout); text(out, json); }
    else if constexpr (is_optional<V>::value) { if (value.isEmpty()) out += 'u'; else encode(out, value.value()); }
    else if constexpr (std::is_same_v<V, std::vector<double>>) { out += 'D'; count(out, value.size()); raw(out, value.data(), value.size() * sizeof(double)); }
    else if constexpr (is_vector<V>::value || is_array<V>::value) { out += 'a'; count(out, value.size()); for (const auto& element : value) encode(out, element); }
    else if constexpr (is_tuple<V>::value) { out += 'a'; count(out, std::tuple_size_v<V>); std::apply([&](const auto&... element) { (encode(out, element), ...); }, value); }
    else if constexpr (is_map<V>::value) { out += 'm'; count(out, value.size()); for (const auto& [key, element] : value.data()) { encode(out, key); encode(out, element); } }
    else if constexpr (is_set<V>::value) { out += 't'; count(out, value.size()); for (const auto& element : value.data()) encode(out, element); }
    else if constexpr (Record<V>) {
        std::size_t fields = 0; value.ets_fields([&](const char*, const auto&) { ++fields; });
        out += 'o'; count(out, fields); value.ets_fields([&](const char* name, const auto& field) { text(out, name); encode(out, field); });
    }
    else if constexpr (Sum<V>) std::visit([&](const auto& alternative) { encode(out, alternative); }, value.data);
    else static_assert(std::is_void_v<V>, "tipo que no se puede enviar a otro hilo");
}

struct Reader {
    const std::string& bytes; std::size_t at = 0;
    bool take(void* target, std::size_t size) { if (bytes.size() - at < size) return false; std::memcpy(target, bytes.data() + at, size); at += size; return true; }
    char tag() { return at < bytes.size() ? bytes[at++] : '\0'; }
    bool length(std::size_t& value) { std::uint64_t n = 0; if (!take(&n, sizeof n) || n > bytes.size() * 8 + 8) return false; value = n; return true; }
    bool text(std::string& value) { std::size_t size = 0; if (!length(size) || bytes.size() - at < size) return false; value.assign(bytes, at, size); at += size; return true; }
    // Salta un valor entero (un campo que el receptor no declara).
    bool skip() {
        std::size_t n = 0; std::string name;
        switch (tag()) {
            case 'u': return true;
            case 'b': ++at; return true;
            case 'i': case 'd': at += 8; return at <= bytes.size();
            case 's': return text(name);
            case 'D': if (!length(n)) return false; at += n * sizeof(double); return at <= bytes.size();
            case 'a': case 't': if (!length(n)) return false; while (n--) if (!skip()) return false; return true;
            case 'm': if (!length(n)) return false; while (n--) if (!skip() || !skip()) return false; return true;
            case 'o': if (!length(n)) return false; while (n--) if (!text(name) || !skip()) return false; return true;
            default: return false;
        }
    }
};

template<class T> bool decode(Reader& in, T& target) {
    using V = std::remove_cvref_t<T>;
    if constexpr (is_slot<V>::value) { typename is_slot<V>::inner inner{}; if (!decode(in, inner)) return false; target.set(std::move(inner)); return true; }
    else if constexpr (std::is_same_v<V, bool>) { if (in.tag() != 'b') return false; target = in.tag() == '1'; return true; }
    else if constexpr (std::is_arithmetic_v<V> || std::is_enum_v<V>) {
        const char tag = in.tag(); double number = 0; std::int64_t integer = 0;
        if (tag == 'i') { if (!in.take(&integer, sizeof integer)) return false; target = static_cast<V>(integer); return true; }
        if (tag != 'd' || !in.take(&number, sizeof number)) return false;
        if constexpr (!std::is_floating_point_v<V>) if (std::trunc(number) != number) return false;
        target = static_cast<V>(number); return true;
    }
    else if constexpr (std::is_same_v<V, std::string>) return in.tag() == 's' && in.text(target);
    else if constexpr (std::is_same_v<V, ets_json_value>) { std::string json, error; return in.tag() == 's' && in.text(json) && ets_json_parser::parseDocument(json, target, error); }
    else if constexpr (is_optional<V>::value) {
        if (in.at < in.bytes.size() && in.bytes[in.at] == 'u') { ++in.at; target = V(); return true; }
        std::remove_cvref_t<decltype(target.value())> inner{}; if (!decode(in, inner)) return false; target = V(std::move(inner)); return true;
    }
    else if constexpr (is_vector<V>::value || is_array<V>::value) {
        const char tag = in.tag(); std::size_t size = 0; if ((tag != 'a' && tag != 'D') || !in.length(size)) return false;
        if constexpr (is_array<V>::value) { if (size != target.size()) return false; } else target = V();
        if constexpr (std::is_same_v<V, std::vector<double>>) if (tag == 'D') { if (in.bytes.size() - in.at < size * sizeof(double)) return false; target.resize(size); return in.take(target.data(), size * sizeof(double)); }
        for (std::size_t k = 0; k < size; ++k) {
            typename V::value_type element{};
            if (tag == 'D') { if constexpr (std::is_arithmetic_v<typename V::value_type>) { double n = 0; if (!in.take(&n, sizeof n)) return false; element = static_cast<typename V::value_type>(n); } else return false; }
            else if (!decode(in, element)) return false;
            if constexpr (is_array<V>::value) target[k] = std::move(element); else target.push_back(std::move(element));
        }
        return true;
    }
    else if constexpr (is_tuple<V>::value) {
        std::size_t size = 0; if (in.tag() != 'a' || !in.length(size) || size != std::tuple_size_v<V>) return false;
        bool ok = true; std::apply([&](auto&... element) { ((ok = ok && decode(in, element)), ...); }, target); return ok;
    }
    else if constexpr (is_map<V>::value) {
        std::size_t size = 0; if (in.tag() != 'm' || !in.length(size)) return false; target = V();
        while (size--) { std::remove_cvref_t<decltype(target.data().begin()->first)> key{}; std::remove_cvref_t<decltype(target.data().begin()->second)> element{}; if (!decode(in, key) || !decode(in, element)) return false; target.set(std::move(key), std::move(element)); }
        return true;
    }
    else if constexpr (is_set<V>::value) {
        std::size_t size = 0; if (in.tag() != 't' || !in.length(size)) return false; target = V();
        while (size--) { std::remove_cvref_t<decltype(*target.data().begin())> element{}; if (!decode(in, element)) return false; target.add(std::move(element)); }
        return true;
    }
    else if constexpr (Record<V>) {
        // Por nombre: el receptor puede declarar menos campos, o en otro orden.
        std::size_t size = 0; if (in.tag() != 'o' || !in.length(size)) return false;
        std::map<std::string, std::size_t> fields; while (size--) { std::string name; if (!in.text(name)) return false; fields[name] = in.at; if (!in.skip()) return false; }
        const std::size_t end = in.at; bool ok = true;
        target.ets_fields([&](const char* name, auto& field) {
            if (!ok) return; using F = std::remove_cvref_t<decltype(field)>; const auto found = fields.find(name);
            if (found != fields.end()) { in.at = found->second; ok = decode(in, field); return; }
            if constexpr (optionalField<F>()) { if constexpr (is_slot<F>::value) field.set(typename is_slot<F>::inner()); else field = F(); } else ok = false;
        });
        in.at = end; return ok;
    }
    else if constexpr (Sum<V>) {
        bool ok = false; const std::size_t start = in.at; std::size_t end = start;
        auto attempt = [&](auto tag) { if (ok) return; using A = typename decltype(tag)::type; A alternative{}; in.at = start; if (decode(in, alternative)) { target.data = std::move(alternative); ok = true; end = in.at; } };
        [&]<class... A>(std::variant<A...>*) { (attempt(std::type_identity<A>{}), ...); }(static_cast<decltype(target.data)*>(nullptr));
        in.at = end; return ok;
    }
    else { static_assert(std::is_void_v<V>, "tipo que no se puede recibir de otro hilo"); return false; }
}
template<class T> std::string pack(const T& value) { std::string out; encode(out, value); return out; }
template<class T> bool unpack(const std::string& bytes, T& target) { Reader in{bytes}; return decode(in, target) && in.at == bytes.size(); }

// --- Enlace con el programa -------------------------------------------------
using Worker = ets::workers::Worker<std::string, std::string>;
using Port = ets::workers::ParentPort<std::string, std::string>;
// La pone el programa generado: ejecuta los módulos del worker número `index`.
inline void (*program)(int index) = nullptr;
// Los finalizadores del worker, cuando ya no le queda trabajo.
inline void (*finalize)(int index) = nullptr;
inline std::atomic<int> lastThread{0};
inline thread_local int thread = 0;
inline thread_local Port* port = nullptr;
inline thread_local std::string data;

// Oyentes de un Worker (o de parentPort, id 0), en el orden en que se añadieron.
struct Listener { std::function<bool(const std::string&)> call; bool once = false; std::uint64_t serial = 0; };
struct Emitter {
    std::map<std::string, std::vector<Listener>> listeners; std::uint64_t serial = 0;
    bool has(const std::string& event) const { const auto found = listeners.find(event); return found != listeners.end() && !found->second.empty(); }
    // Copia: un oyente puede añadir o quitar oyentes mientras se reparte.
    bool emit(const std::string& event, const std::string& bytes) {
        if (!has(event)) return false;
        const std::vector<Listener> current = listeners[event]; bool understood = true;
        std::erase_if(listeners[event], [](const Listener& listener) { return listener.once; });
        for (const Listener& listener : current) understood = listener.call(bytes) && understood;
        if (!understood && !emit("messageerror", pack(std::string("el mensaje no encaja con el tipo que espera el receptor"))))
            std::fprintf(stderr, "worker_threads: un mensaje no encaja con el tipo que espera el receptor y se descarta\n");
        return true;
    }
};
struct Entry { Worker worker; std::shared_ptr<Emitter> emitter; };
inline thread_local std::map<int, Entry> workers;
inline thread_local Emitter portEmitter;

// process.exit() y el final del programa con workers en marcha: como en Node, acaban en
// el acto; destruir las variables estáticas con otros hilos vivos sería una carrera.
[[noreturn]] inline void exitNow(int code) noexcept { std::cout.flush(); std::cerr.flush(); std::fflush(nullptr); std::_Exit(code); }
inline const bool exitHookInstalled = (ets_exit_now = &exitNow, true);
inline void finish() { if (ets::workers::alive > 0) exitNow(0); }

// Un módulo con await en el nivel superior. Con terminate() se abandona en ese await y su
// tarea se destruye con normalidad: no hace falta cortar el hilo.
inline bool await(ets::Task<void> task) { task.start(); while (!task.done()) if (!port->step()) return false; return true; }

struct Settings { std::string data = "u", name; ets::workers::Options options; };
template<class O> Settings settings(const O& options) {
    Settings result;
    if constexpr (Record<O>) options.ets_fields([&](const char* label, const auto& field) {
        const std::string key = label;
        if (key == "workerData") result.data = pack(field);
        else if (key == "name") unpack(pack(field), result.name);
        else if (key == "resourceLimits") {
            const std::string packed = pack(field); Reader in{packed}; std::size_t size = 0; std::string inner; double value = 0;
            if (in.tag() == 'o' && in.length(size)) while (size-- && in.text(inner) && decode(in, value)) if (inner == "stackSizeMb") result.options.stackSizeMb = static_cast<std::size_t>(value);
        }
    });
    return result;
}
template<class O> double workerStart(const std::string& filename, const O& options) {
    if (!filename.starts_with("estatic:worker:")) { std::fprintf(stderr, "worker_threads: la ruta del worker tiene que conocerse al compilar: %s\n", filename.c_str()); std::exit(1); }
    const int index = std::atoi(filename.c_str() + 15); const int id = ++lastThread; Settings chosen = settings(options);
    auto emitter = std::make_shared<Emitter>();
    Worker worker([index, id, bytes = std::move(chosen.data), name = std::move(chosen.name)](Port& parent) {
#ifdef __linux__
        if (!name.empty()) pthread_setname_np(pthread_self(), name.substr(0, 15).c_str());
#endif
        thread = id; port = &parent; data = bytes; ets_thread_exit = [](int code) { port->exit(code); };
        parent.onFinish([index] { finalize(index); port = nullptr; portEmitter = Emitter(); });
        program(index);
    }, chosen.options);
    worker.onOnline([emitter] { emitter->emit("online", "u"); });
    worker.onMessage([emitter](const std::string& bytes) { emitter->emit("message", bytes); });
    worker.onError([emitter](const std::string& message) {
        // Como en Node: un "error" sin oyente termina el programa.
        if (!emitter->emit("error", pack(message))) { std::fprintf(stderr, "Error: %s\n", message.c_str()); exitNow(1); }
    });
    worker.onExit([emitter](int code) { emitter->emit("exit", pack(static_cast<double>(code))); });
    workers.emplace(id, Entry{std::move(worker), std::move(emitter)});
    return id;
}
inline Entry* find(double id) { const auto found = workers.find(static_cast<int>(id)); return found == workers.end() ? nullptr : &found->second; }
template<class T> void workerSend(double id, const T& value) { if (Entry* entry = find(id)) entry->worker.postMessage(pack(value)); }
template<class T> void portSend(const T& value) { if (port) port->postMessage(pack(value)); }
template<class F> struct argument;
template<class R, class A> struct argument<std::function<R(A)>> { using type = std::remove_cvref_t<A>; };
template<class F> void add(Emitter& emitter, const std::string& event, bool once, F listener) {
    using T = typename argument<F>::type;
    emitter.listeners[event].push_back({[call = std::move(listener)](const std::string& bytes) { T value{}; if (!unpack(bytes, value)) return false; call(std::move(value)); return true; }, once, ++emitter.serial});
}
template<class F> void workerListen(double id, const std::string& event, bool once, F listener) { if (Entry* entry = find(id)) add(*entry->emitter, event, once, std::move(listener)); }
inline void workerOnline(double id, bool once, const std::function<void()>& listener) {
    if (Entry* entry = find(id)) entry->emitter->listeners["online"].push_back({[listener](const std::string&) { listener(); return true; }, once, 0});
}
inline void workerForget(double id, const std::string& event) { if (Entry* entry = find(id)) entry->emitter->listeners.erase(event); }
// El worker sigue vivo mientras el puerto tenga oyentes de "message".
inline void updatePort() {
    if (!port) return;
    if (!portEmitter.has("message")) { port->onMessage(nullptr); return; }
    port->onMessage([](const std::string& bytes) { portEmitter.emit("message", bytes); updatePort(); });
}
template<class F> void portListen(const std::string& event, bool once, F listener) { add(portEmitter, event, once, std::move(listener)); if (event == "message") updatePort(); }
inline void portForget(const std::string& event) { portEmitter.listeners.erase(event); updatePort(); }
inline ets::Task<double> workerTerminate(double id) { Entry* entry = find(id); if (!entry) co_return 1; Worker worker = entry->worker; co_return co_await worker.terminate(); }
inline void workerReference(double id, bool wanted) { if (Entry* entry = find(id)) { if (wanted) entry->worker.ref(); else entry->worker.unref(); } }
inline void portClose() { portEmitter.listeners.erase("message"); if (port) port->close(); }
inline void fail(const std::string& message) { if (port) { port->fail(message); port->exit(1); } else { std::fprintf(stderr, "Error: %s\n", message.c_str()); std::exit(1); } }
inline bool isMain() { return thread == 0; }
inline double threadId() { return thread; }
// `workerData as T`
template<class T> T initialData() {
    T value{}; if (!unpack(data.empty() ? std::string("u") : data, value)) fail("workerData no encaja con el tipo pedido");
    return value;
}

}  // namespace ets_worker_lib
