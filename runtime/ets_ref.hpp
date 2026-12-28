#pragma once
// Objetos por referencia (--ref-objects, #534).
//
// Ref es una referencia contada a un objeto de cualquier clase: `Dog[]` y `Animal[]` son el mismo
// std::vector<Ref>, así que verlos con otro tipo no copia ni convierte nada. La clase del objeto
// va con él; el tipo estático lo sabe el código generado, y as<T>() lo comprueba (en TypeScript
// los arrays son covariantes y un Animal[] puede acabar guardando un gato en un Dog[]).
// Rc<T> es lo mismo para arrays, tuplas, Map y Set, que sí tienen un tipo de C++ fijo, y Fn<F>
// para funciones, que en JavaScript también tienen identidad.
#include <atomic>
#include <coroutine>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <new>
#include <ostream>
#include <string>
#include <tuple>
#include <type_traits>
#include <utility>
#include <variant>
#include <vector>
#include "ets_ir.hpp"
#include "ets_map.hpp"
#include "ets_optional.hpp"
#include "ets_string.hpp"

namespace ets::ir {
// Solo hay varios hilos con workers o con un servidor HTTP: entonces el compilador define
// ETS_ATOMIC_REFS. Sin ellos, contar referencias es sumar uno.
#ifdef ETS_ATOMIC_REFS
struct Count {
    std::atomic<std::uint32_t> value;
    explicit Count(std::uint32_t start) : value(start) {}
    void up() { value.fetch_add(1, std::memory_order_relaxed); }
    bool down() { return value.fetch_sub(1, std::memory_order_acq_rel) == 1; }
    bool lock() { std::uint32_t seen = value.load(); while (seen != 0) if (value.compare_exchange_weak(seen, seen + 1)) return true; return false; }
    std::uint32_t now() const { return value.load(); }
};
#else
struct Count {
    std::uint32_t value;
    explicit Count(std::uint32_t start) : value(start) {}
    void up() { ++value; }
    bool down() { return --value == 0; }
    bool lock() { if (value == 0) return false; ++value; return true; }
    std::uint32_t now() const { return value; }
};
#endif

// Identidad de cada clase: el código generado la especializa con id y nombre.
template<class T> struct ObjectClass { static constexpr std::uint32_t id = 0; static constexpr const char* name = ""; };
// ¿Un objeto con ese id es un T? El generador añade covers() a las clases con hijas (--inheritance).
template<class T> constexpr bool class_covers(std::uint32_t id) { if constexpr (requires { ObjectClass<T>::covers(id); }) return ObjectClass<T>::covers(id); else return false; }
// Lo comprobado con !== undefined puede haber cambiado desde otra referencia.
template<class O> auto& present(O& value) { if (!value.isPresent()) [[unlikely]] required(false, "TypeError: se usa un valor que ahora es undefined"); return value.value(); }
[[noreturn]] inline void wrong_class() { required(false, "Se usa un objeto como si fuera de otra clase"); std::abort(); }

struct Head;
struct TypeOps {
    std::uint32_t id;
    void (*destroy)(Head*);
    void (*free)(Head*);
};
struct Head {
    Count strong{1};
    Count weak{1};  // las débiles, más una por todas las fuertes
    const TypeOps* ops;
    explicit Head(const TypeOps* ops) : ops(ops) {}
    std::uint32_t typeId() const { return ops->id; }
};
static_assert(sizeof(Head) == 16, "Head debe ocupar 16 bytes");
template<class T> struct Block : Head {
    union { T value; };
    static constexpr TypeOps table{
        ObjectClass<T>::id,
        [](Head* head) { static_cast<Block*>(head)->value.~T(); },
        [](Head* head) { delete static_cast<Block*>(head); }
    };
    template<class... A> explicit Block(A&&... args) : Head(&table) { new (&value) T(std::forward<A>(args)...); }
    ~Block() {}
};
inline void drop_weak(Head* head) { if (head->weak.down()) head->ops->free(head); }
// Soltar una lista enlazada larga libera un nodo dentro de otro: a partir de cierta profundidad se
// dejan apuntados y se sueltan después, para no agotar la pila.
struct Releasing { int depth = 0; std::vector<Head*> later; };
inline thread_local Releasing releasing;
[[gnu::noinline]] inline void finish(Head* head) {
    if (releasing.depth > 200) { releasing.later.push_back(head); return; }
    ++releasing.depth; head->ops->destroy(head); --releasing.depth; drop_weak(head);
    while (releasing.depth == 0 && !releasing.later.empty()) { Head* next = releasing.later.back(); releasing.later.pop_back(); ++releasing.depth; next->ops->destroy(next); --releasing.depth; drop_weak(next); }
}

// Lo común a Ref, Rc y Fn.
struct Handle {
    Head* head = nullptr;
    Handle() = default;
    explicit Handle(Head* owned) : head(owned) {}
    Handle(const Handle& other) : head(other.head) { if (head) head->strong.up(); }
    Handle(Handle&& other) noexcept : head(std::exchange(other.head, nullptr)) {}
    Handle& operator=(const Handle& other) { Head* next = other.head; if (next) next->strong.up(); release(std::exchange(head, next)); return *this; }
    Handle& operator=(Handle&& other) noexcept { if (this != &other) release(std::exchange(head, std::exchange(other.head, nullptr))); return *this; }
    ~Handle() { release(head); }
    static void release(Head* old) { if (old && old->strong.down()) finish(old); }
    explicit operator bool() const { return head != nullptr; }
    const void* get() const { return head; }
};
template<class T> concept handle = std::is_base_of_v<Handle, T>;

class Ref : public Handle {
    using Handle::Handle;
public:
    static constexpr bool shared_object = true;
    Ref() = default;
    static Ref adopt(Head* head) { return Ref(head); }
    template<class T> static Ref make(T value) { return Ref(new Block<T>(std::move(value))); }
    std::uint32_t id() const { return head->typeId(); }
    template<class T> T& as() const { const std::uint32_t actual = head->typeId(); if (actual != ObjectClass<T>::id && !class_covers<T>(actual)) [[unlikely]] wrong_class();
        // En una hija, la parte de T va al principio (herencia simple): está en el mismo sitio.
        static_assert(alignof(T) <= alignof(Head)); return static_cast<Block<T>*>(head)->value; }
    // ¿Es de alguna de estas clases?
    template<class... T> bool is() const { const std::uint32_t actual = head->typeId(); return ((actual == ObjectClass<T>::id) || ...); }
    bool operator==(const Ref& other) const { return head == other.head; }
};
template<class T> class Rc : public Handle {
    using Handle::Handle;
public:
    using element_type = T;
    static constexpr bool shared_body = true;
    Rc() = default;
    static Rc adopt(Head* head) { return Rc(head); }
    static Rc make(T value) { return Rc(new Block<T>(std::move(value))); }
    T& operator*() const { return static_cast<Block<T>*>(head)->value; }
    T* operator->() const { return &**this; }
    bool operator==(const Rc& other) const { return head == other.head; }
};
// Un Ref del que se sabe la clase, para leer JSON (runtime/lib/json.hpp).
template<class... T> struct RefTo : Ref { using object_types = std::tuple<T*...>; RefTo() = default; RefTo(Ref ref) : Ref(std::move(ref)) {} };
template<class T> struct is_rc : std::false_type {};
template<class T> struct is_rc<Rc<T>> : std::true_type {};
// Un objeto literal con el tipo de una interfaz, o el que guarda una interfaz por valor.
template<class V> Ref own_object(V value) {
    if constexpr (requires { std::visit([](auto&) {}, value.data); }) return std::visit([](auto& box) -> Ref {
        using B = std::remove_cvref_t<decltype(box)>;
        if constexpr (std::is_same_v<B, std::monostate>) std::abort();
        else if constexpr (requires { box.ref(); }) return box.ref();
        else return Ref::make(std::move(box.get()));
    }, value.data);
    else return Ref::make(std::move(value));
}
// Referencia débil: lock() da el objeto si sigue vivo.
template<class R> class Weak {
    Head* head_ = nullptr;
public:
    Weak(const R& object) : head_(object.head) { if (head_) head_->weak.up(); }
    Weak(const Weak& other) : head_(other.head_) { if (head_) head_->weak.up(); }
    Weak(Weak&& other) noexcept : head_(std::exchange(other.head_, nullptr)) {}
    Weak& operator=(Weak other) noexcept { std::swap(head_, other.head_); return *this; }
    ~Weak() { if (head_) drop_weak(head_); }
    R lock() const { return head_ && head_->strong.lock() ? R::adopt(head_) : R(); }
    bool expired() const { return !head_ || head_->strong.now() == 0; }
    bool holds(const R& object) const { return head_ == object.head; }
    bool operator==(const Weak& other) const { return head_ == other.head_; }
};
// Alternativa de una interfaz por valor cuando la clase es de un módulo con --ref-objects: el
// objeto sigue siendo el mismo. Se usa como Box.
template<class T> class Kept {
    Ref ref_;
public:
    using value_type = T;
    explicit Kept(Ref ref) : ref_(std::move(ref)) {}
    explicit Kept(T value) : ref_(Ref::make(std::move(value))) {}
    const Ref& ref() const { return ref_; }
    T& get() const { return ref_.template as<T>(); }
    bool operator==(const Kept& other) const { return ref_ == other.ref_; }
};

// Una función. Copiarla copia la referencia, y dos son iguales si son la misma. `same` es la
// identidad de otra de la que esta solo es una vista (con parámetros de otro tipo), o de una
// función del programa, que es la misma cada vez que se nombra.
template<class S> class Fn;
template<class R, class... A> class Fn<R(A...)> : public Handle {
    struct Body : Head { const void* same; R (*call)(Body*, A...); Body(const void* same, R (*call)(Body*, A...), const TypeOps* ops) : Head(ops), same(same), call(call) {} };
    template<class F> struct Made : Body {
        union { F value; };
        static constexpr TypeOps table{
            0,
            [](Head* head) { static_cast<Made*>(head)->value.~F(); },
            [](Head* head) { delete static_cast<Made*>(head); }
        };
        Made(F made, const void* same) : Body(same, [](Body* body, A... args) -> R { return static_cast<Made*>(body)->value(std::forward<A>(args)...); }, &table) { new (&value) F(std::move(made)); }
        ~Made() {}
    };
    template<class F> struct SelfMade : Body {
        union { F value; };
        static constexpr TypeOps table{
            0,
            [](Head* head) { static_cast<SelfMade*>(head)->value.~F(); },
            [](Head* head) { delete static_cast<SelfMade*>(head); }
        };
        explicit SelfMade(F made) : Body(nullptr, [](Body* body, A... args) -> R {
            body->strong.up();
            Fn current; current.head = body;
            return static_cast<SelfMade*>(body)->value(std::move(current), std::forward<A>(args)...);
        }, &table) { new (&value) F(std::move(made)); }
        ~SelfMade() {}
    };
    Body* body() const { return static_cast<Body*>(head); }
public:
    Fn() = default;
    template<class F> requires (!std::is_base_of_v<Handle, std::remove_cvref_t<F>> && std::is_invocable_r_v<R, std::remove_cvref_t<F>&, A...>)
    Fn(F&& function, const void* same = nullptr) { head = new Made<std::remove_cvref_t<F>>(std::forward<F>(function), same); }
    template<class F> static Fn self(F&& function) { Fn out; out.head = new SelfMade<std::remove_cvref_t<F>>(std::forward<F>(function)); return out; }
    const void* identity() const { return head && body()->same ? body()->same : head; }
    // La función puede soltarse a sí misma mientras se ejecuta.
    R operator()(A... args) const { required(head != nullptr, "Se llama a una función que no existe"); const Handle alive(*this); return body()->call(body(), std::forward<A>(args)...); }
    bool operator==(const Fn& other) const { return identity() == other.identity(); }
};
template<class T> struct is_fn : std::false_type {};
template<class S> struct is_fn<Fn<S>> : std::true_type {};

// Estas referencias tienen ya un estado vacío: no necesitan el de std::optional.
template<class T> requires handle<T> struct Local<T, false> {
    T value;
    T& get() { return value; }
    const T& get() const { return value; }
    template<class U> void set(U&& next) { value = T(std::forward<U>(next)); }
    T take() { return std::move(value); }
    void drop() noexcept { value = T(); }
};
template<class T> requires handle<T> struct Field<T, false> {
    T value;
    T& get() { return value; }
    const T& get() const { return value; }
    template<class U> void set(U&& next) { value = T(std::forward<U>(next)); }
    T take() { return std::move(value); }
    void drop() noexcept { value = T(); }
    bool operator==(const Field&) const = default;
};

// Recorrido de un Map o un Set compartido: borrar o añadir mientras se recorre hace lo que en
// JavaScript. Mantiene vivo el contenedor y evita que sus entradas cambien de posición.
template<class T> class TableCursor {
    Rc<T> table_; std::size_t at_ = 0; std::uint32_t clears_ = 0; bool open_ = false;
    void close() { if (open_) { table_->unpin(); open_ = false; } }
public:
    TableCursor() = default;
    explicit TableCursor(const Rc<T>& table) : table_(table), clears_(table->clears()), open_(true) { table_->pin(); }
    TableCursor(TableCursor&& other) noexcept : table_(std::move(other.table_)), at_(other.at_), clears_(other.clears_), open_(std::exchange(other.open_, false)) {}
    TableCursor& operator=(TableCursor&& other) noexcept { if (this != &other) { close(); table_ = std::move(other.table_); at_ = other.at_; clears_ = other.clears_; open_ = std::exchange(other.open_, false); } return *this; }
    TableCursor(const TableCursor&) = delete;
    TableCursor& operator=(const TableCursor&) = delete;
    ~TableCursor() { close(); }
    bool more() { if (open_ && clears_ != table_->clears()) { clears_ = table_->clears(); at_ = 0; } if (open_ && table_->seek(at_)) return true; close(); return false; }
    const auto& next() { return table_->slot(at_++); }
};
// Una promesa cuyo valor se ve con otra representación.
template<class To, class From, class F> To convert_task(From task, F convert) { co_return convert(co_await std::move(task)); }

// Las promesas de un array se esperan una vez: se sacan sin cambiar el tamaño del array.
template<class T> std::vector<T> taken(std::vector<T>& from) { std::vector<T> out; out.reserve(from.size()); for (auto& item : from) out.push_back(std::move(item)); return out; }
template<class T> std::vector<T> flat_shared(const std::vector<Rc<std::vector<T>>>& from) { std::vector<T> out; for (const auto& item : from) out.insert(out.end(), item->begin(), item->end()); return out; }
// El callback de flatMap: su array, por valor.
template<class F> struct Unshared { F function; template<class... A> requires std::is_invocable_v<F&, A...> auto operator()(A&&... args) { auto made = function(std::forward<A>(args)...); if constexpr (is_rc<decltype(made)>::value) return *made; else return made; } };
template<class F> Unshared(F) -> Unshared<F>;
// f(objeto) con su clase; lo define el código generado, que conoce todas.
template<class F> void visit_object(const Ref& object, F&& function);
}  // namespace ets::ir

template<> struct std::hash<ets::ir::Ref> { std::size_t operator()(const ets::ir::Ref& value) const noexcept { return std::hash<const void*>{}(value.get()); } };
template<class T> struct std::hash<ets::ir::Rc<T>> { std::size_t operator()(const ets::ir::Rc<T>& value) const noexcept { return std::hash<const void*>{}(value.get()); } };
template<class S> struct std::hash<ets::ir::Fn<S>> { std::size_t operator()(const ets::ir::Fn<S>& value) const noexcept { return std::hash<const void*>{}(value.identity()); } };

namespace ets {
// console.log de un objeto: `Dog { name: 'Toby' }`, como util.inspect de Node.
struct InspectSeen { std::vector<const void*> open; std::vector<const void*> circular; };
inline thread_local InspectSeen inspect_seen;
template<class Show> std::string inspect_shared(const void* object, Show&& show) {
    for (const void* open : inspect_seen.open) if (open == object) {
        std::size_t at = 0; while (at < inspect_seen.circular.size() && inspect_seen.circular[at] != object) ++at;
        if (at == inspect_seen.circular.size()) inspect_seen.circular.push_back(object);
        return "[Circular *" + std::to_string(at + 1) + "]";
    }
    inspect_seen.open.push_back(object); std::string text = show(); inspect_seen.open.pop_back();
    for (std::size_t at = 0; at < inspect_seen.circular.size(); ++at) if (inspect_seen.circular[at] == object) { const std::string mark = "<ref *" + std::to_string(at + 1) + "> "; if (text.compare(0, mark.size(), mark) != 0) text = mark + text; }
    if (inspect_seen.open.empty()) inspect_seen.circular.clear();
    return text;
}
template<class T> std::string inspect_record(InspectContext& ctx, const T& value, int depth, const void* object = nullptr) {
    if (double time = 0; date_value(value, time)) return date_text(time);
    std::string name = ir::ObjectClass<T>::name;
    if (depth > 2) return "[" + (name.empty() ? std::string("Object") : name) + "]";
    ctx.currentDepth = depth; std::vector<std::string> output;
    value.ets_fields([&](const char* key, const auto& field) {
        // Un campo opcional que nadie ha escrito no existe en el objeto de JavaScript.
        using V = std::remove_cvref_t<decltype(field.get())>;
        if constexpr (inspect_optional<V>::value) if (!field.get().isPresent() && !field.get().isNull() && name.empty()) {
            if constexpr (requires { T::ets_optional; }) { if (std::string(T::ets_optional).find("," + std::string(key) + ",") != std::string::npos) return; }
        }
        bool plain = key[0] != 0 && !(key[0] >= '0' && key[0] <= '9'); for (const char* c = key; *c; ++c) if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') || *c == '_' || *c == '$')) plain = false;
        output.push_back((plain ? std::string(key) : inspect_string(key)) + ": " + (ir::is_fn<V>::value ? "[Function: " + std::string(key) + "]" : inspect_entry(ctx, field.get(), depth + 1)));
    });
    if (output.empty()) return name.empty() ? "{}" : name + " {}";
    // Si algo de dentro vuelve a este objeto, la marca cuenta para el ancho de la línea.
    if (object) for (std::size_t at = 0; at < inspect_seen.circular.size(); ++at) if (inspect_seen.circular[at] == object) name = "<ref *" + std::to_string(at + 1) + ">" + (name.empty() ? "" : " " + name);
    return inspect_join(ctx, output, name, "{", "}", false, false, false, depth);
}
template<> struct inspect_custom<ir::Ref> : std::true_type {
    static std::string show(InspectContext& ctx, const ir::Ref& value, int depth) {
        if (!value) return "undefined";
        return inspect_shared(value.get(), [&] { std::string text; ir::visit_object(value, [&](const auto& object) { text = inspect_record(ctx, object, depth, value.get()); }); return text; });
    }
};
template<class T> struct inspect_custom<ir::Rc<T>> : std::true_type {
    static std::string show(InspectContext& ctx, const ir::Rc<T>& value, int depth) { if (!value) return "undefined"; return inspect_shared(value.get(), [&] { return inspect_value(ctx, *value, depth); }); }
};
template<class S> struct inspect_custom<ir::Fn<S>> : std::true_type { static std::string show(InspectContext&, const ir::Fn<S>&, int) { return "[Function (anonymous)]"; } };
// Lo que nadie captura: "TypeError: mensaje".
inline std::string uncaught_text(const ir::Ref& error) {
    std::string name, message; if (error) visit_object(error, [&](const auto& object) { object.ets_fields([&](const char* key, const auto& field) {
        if constexpr (std::is_same_v<std::remove_cvref_t<decltype(field.get())>, std::string>) { if (std::string(key) == "name") name = field.get(); else if (std::string(key) == "message") message = field.get(); }
    }); });
    return name.empty() ? "Error" : name + ": " + message;
}
// Un error que sale de un módulo que copia viaja compartido, como los demás.
struct SharedError { template<class E> auto operator()(const E& error) const { if constexpr (ir::handle<E>) return error; else return ir::own_object(error); } };
}  // namespace ets
