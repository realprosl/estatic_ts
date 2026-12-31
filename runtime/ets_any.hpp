#pragma once
// any y unknown (--any, --unknown; docs/any.md): un valor con etiqueta, 16 bytes.
//
// `type` dice qué hay (y cómo se usa: cada tipo de C++ tiene su tabla de operaciones, que se
// crea la primera vez) y `number`/`flag`/`head` es el dato: un número, un booleano o un puntero
// contado al mismo bloque que usan Ref, Rc y Fn (ets_ref.hpp). Guardar un objeto compartido en un
// any no lo copia: es él mismo. Sin --ref-objects los objetos se copian, y el any comparte su copia.
//
// D es siempre el tipo "a la vista": como el de C++, pero con las clases de cada Ref (RefTo<C>).
#define ETS_ANY 1
#include <algorithm>
#include <any>
#include <array>
#include <cmath>
#include <cstring>
#include <deque>
#include <exception>
#include <iostream>
#include <memory>
#include <span>
#include <string>
#include <string_view>
#include <unordered_map>
#include "ets_ref.hpp"
#include "ets_bigint.hpp"
#include "ets_number.hpp"
#include "ets_symbol.hpp"
#include "ets_generator.hpp"
#include "runtime/lib/numeric.hpp"

namespace ets { template<class T> class Task; }
namespace ets::ir {

#ifdef ETS_PLAIN_OBJECTS
// Sin --ref-objects no hay ningún Ref que recorrer.
template<class F> void visit_object(const Ref&, F&&) {}
#endif
enum class Tag : std::uint8_t { Undefined, Null, Boolean, Number, BigInt, Symbol, String, Array, Map, Set, Object, Function, Promise, Iterator, Other };
class Any;
struct AnyClass;
// Por qué un valor no encaja en un tipo: qué se esperaba, dónde y qué hay.
struct Miss { std::string wanted, path, found; bool fail(std::string want, const Any& value); void at(const std::string& step) { path = step + path; } };
struct AnyType {
    Tag tag; const void* plain;  // plain: el tipo de C++ de lo que hay dentro
    std::size_t (*size)(void*) = nullptr;
    Any (*at)(void*, std::size_t) = nullptr;
    void (*put)(void*, std::size_t, const Any&) = nullptr;
    void (*splice)(void*, std::size_t, std::size_t, const Any*, std::size_t) = nullptr;
    bool (*find)(void*, const Any&, Any*) = nullptr;              // Map y Set
    void (*store)(void*, const Any&, const Any&) = nullptr;
    bool (*erase)(void*, const Any&) = nullptr;
    void (*clear)(void*) = nullptr;
    bool (*step)(void*, std::size_t&, Any&, Any&) = nullptr;      // recorrido: posición, clave y valor
    void (*pin)(void*, bool) = nullptr;
    const AnyClass& (*members)() = nullptr;                        // objetos de una clase
    Any (*call)(Head*, const Any*, std::size_t) = nullptr;
    const void* (*identity)(Head*) = nullptr;
    std::string (*show)(InspectContext&, Head*, int) = nullptr;
    bool record = false;                                           // un Record: Map que se ve como objeto
};
inline constexpr AnyType undefined_type{Tag::Undefined, nullptr}, null_type{Tag::Null, nullptr}, boolean_type{Tag::Boolean, nullptr}, number_type{Tag::Number, nullptr};
template<class T> inline constexpr char plain_id = 0;

class Any {
public:
    static constexpr bool dynamic_value = true;
    const AnyType* type = &undefined_type;
    union { double number; bool flag; Head* head; };
    Any() : number(0) {}
    Any(double value) : type(&number_type), number(value) {}
    explicit Any(bool value) : type(&boolean_type), flag(value) {}
    Any(const AnyType* type, Head* owned) : type(type), head(owned) {}
    Any(std::string text);
    static Any null() { Any out; out.type = &null_type; return out; }
    static Any share(const AnyType* type, Head* head) { head->strong.up(); return Any(type, head); }
    Any(const Any& other) : type(other.type) { std::memcpy(&number, &other.number, sizeof number); if (heap()) head->strong.up(); }
    Any(Any&& other) noexcept : type(std::exchange(other.type, &undefined_type)) { std::memcpy(&number, &other.number, sizeof number); }
    Any& operator=(Any other) noexcept { std::swap(type, other.type); double mine; std::memcpy(&mine, &number, sizeof mine); std::memcpy(&number, &other.number, sizeof mine); std::memcpy(&other.number, &mine, sizeof mine); return *this; }
    ~Any() { if (heap()) Handle::release(head); }
    Tag tag() const { return type->tag; }
    bool heap() const { return type->tag >= Tag::BigInt; }
    bool nullish() const { return type->tag <= Tag::Null; }
    // El contenido del bloque: va justo después de la cabecera.
    void* body() const { return reinterpret_cast<char*>(head) + sizeof(Head); }
    const std::string& text() const { return *static_cast<const std::string*>(body()); }
    const ets::BigInt& big() const { return *static_cast<const ets::BigInt*>(body()); }
    bool operator==(const Any& other) const;  // SameValueZero, como las claves de un Map
};
static_assert(sizeof(Any) == 16);
// El último parámetro de una función con `...resto`: así la etiqueta de la función lo sabe.
template<class T> struct RestOf : T { RestOf() = default; RestOf(T value) : T(std::move(value)) {} };
template<class T> struct is_rest : std::false_type {};
template<class T> struct is_rest<RestOf<T>> : std::true_type { using type = T; };

// Los errores de lo que solo se sabe al ejecutar. Con excepciones, el código generado pone aquí
// cómo se lanza un TypeError; sin ellas, el programa termina con el mensaje.
inline void (*any_thrower)(const std::string&) = nullptr;
[[noreturn, gnu::noinline]] inline void any_error(const std::string& message) {
    if (any_thrower) any_thrower(message);
    std::fflush(stdout); std::cout.flush(); std::fprintf(stderr, "Uncaught TypeError: %s\n", message.c_str()); std::exit(1);
}

struct AnyMember { std::string name; std::size_t offset; Any (*load)(const void*); void (*store)(void*, const Any&, const std::string&); bool optional; };
struct AnyMethod { const char* name; Any (*call)(const Any&, const Any*, std::size_t); };
struct AnyClass {
    const char* name = ""; std::vector<AnyMember> members; std::span<const AnyMethod> methods; bool error = false;
    const AnyMember* member(std::string_view key) const { for (const auto& item : members) if (item.name == key) return &item;
    return nullptr; }
    const AnyMethod* method(std::string_view key) const { for (const auto& item : methods) if (key == item.name) return &item;
    return nullptr; }
};
// Métodos de cada clase que el programa llama por su nombre sobre un any: los da el código generado.
template<class T> std::span<const AnyMethod> any_methods() { return {}; }

// Lo que crea un any por su cuenta: { … }, [ … ]. Si después se pide con un tipo (`x as Config`,
// const nombres: string[] = x), se convierte una vez y `real` pasa a ser ese objeto: siguen siendo el mismo.
struct List { std::vector<Any> items; Any real; };
struct Dict { ets::Map<std::string, Any> entries; Any real; };
extern const AnyType list_type, dict_type, string_type, bigint_type, symbol_type, table_type, unique_type, bound_type, cursor_type;
using Table = ets::Map<Any, Any>;
using Unique = ets::Set<Any>;
inline Any::Any(std::string value) : type(&string_type), head(new Block<std::string>(std::move(value))) { }
template<class T> Any any_box(const AnyType* type, T value) { static_assert(alignof(T) <= alignof(Head)); return Any(type, new Block<T>(std::move(value))); }
inline Any any_list(std::vector<Any> items) { return any_box(&list_type, List{std::move(items), {}}); }
inline Any any_dict() { return any_box(&dict_type, Dict{}); }
inline List& as_list(const Any& value) { return *static_cast<List*>(value.body()); }
inline Dict& as_dict(const Any& value) { return *static_cast<Dict*>(value.body()); }
// El array o el objeto de verdad. Un Dict convertido se sigue mirando: guarda el orden y lo que su tipo no declara.
inline const Any& real(const Any& value) { if (value.type == &list_type) { const Any& next = as_list(value).real; return next.tag() == Tag::Undefined ? value : next; } return value; }
inline const Any* seen_as(const Any& value) { if (value.type != &dict_type) return nullptr;
const Any& next = as_dict(value).real; return next.tag() == Tag::Undefined ? nullptr : &next; }
inline const void* any_identity(const Any& value) { const Any* same = value.type == &dict_type ? seen_as(value) : value.type == &list_type ? &real(value) : nullptr; const Any& it = same ? *same : value; return it.type->identity ? it.type->identity(it.head) : it.head; }

// ---- typeof, truthiness, comparaciones y texto ----
inline const char* any_typeof(const Any& value) {
    switch (value.tag()) { case Tag::Undefined: return "undefined"; case Tag::Boolean: return "boolean"; case Tag::Number: return "number"; case Tag::BigInt: return "bigint"; case Tag::Symbol: return "symbol"; case Tag::String: return "string"; case Tag::Function: return "function"; default: return "object"; }
}
// Para los mensajes: qué hay.
inline std::string any_kind(const Any& value) {
    switch (value.tag()) { case Tag::Null: return "null"; case Tag::Array: return "array"; case Tag::Map: return "Map"; case Tag::Set: return "Set"; case Tag::Promise: return "Promise"; case Tag::Object: if (value.type->members && *value.type->members().name) return value.type->members().name;
    return "object"; default: return any_typeof(value); }
}
inline bool Miss::fail(std::string want, const Any& value) { wanted = std::move(want); path.clear(); found = any_kind(value); return false; }
inline bool any_truthy(const Any& value) {
    switch (value.tag()) { case Tag::Undefined: case Tag::Null: return false; case Tag::Boolean: return value.flag; case Tag::Number: return value.number != 0 && value.number == value.number; case Tag::String: return !value.text().empty(); case Tag::BigInt: return !(value.big() == ets::BigInt(0)); default: return true; }
}
inline bool any_same(const Any& a, const Any& b) {  // ===
    if (a.tag() != b.tag()) return false;
    switch (a.tag()) { case Tag::Undefined: case Tag::Null: return true; case Tag::Boolean: return a.flag == b.flag; case Tag::Number: return a.number == b.number; case Tag::String: return a.text() == b.text(); case Tag::BigInt: return a.big() == b.big(); case Tag::Symbol: return *static_cast<const ets::Symbol*>(a.body()) == *static_cast<const ets::Symbol*>(b.body()); default: return any_identity(a) == any_identity(b); }
}
inline bool Any::operator==(const Any& other) const { return any_same(*this, other) || (tag() == Tag::Number && other.tag() == Tag::Number && number != number && other.number != other.number); }

std::string any_text(const Any& value);
Any any_invoke(const Any& function, const Any* args, std::size_t count, const char* name = nullptr);
Any any_get(const Any& object, const std::string& key);
void any_set(const Any& object, const std::string& key, const Any& value);
Any any_index(const Any& object, const Any& key);
std::vector<std::string> any_keys(const Any& object);
std::vector<Any> any_items(const Any& source);
Any any_method(const Any& self, const std::string& name, const Any* args, std::size_t count, const char* text);

// ---- De C++ a any: any_from<D>(valor) ----
template<class D> struct Plain { using type = D; };
template<class... T> struct Plain<RefTo<T...>> { using type = Ref; };
template<class T> struct Plain<Rc<T>> { using type = Rc<typename Plain<T>::type>; };
template<class T> struct Plain<ets::Optional<T>> { using type = ets::Optional<typename Plain<T>::type>; };
template<class T> struct Plain<std::vector<T>> { using type = std::vector<typename Plain<T>::type>; };
template<class T, std::size_t N> struct Plain<std::array<T, N>> { using type = std::array<typename Plain<T>::type, N>; };
template<class... T> struct Plain<std::tuple<T...>> { using type = std::tuple<typename Plain<T>::type...>; };
template<class K, class V> struct Plain<ets::Map<K, V>> { using type = ets::Map<typename Plain<K>::type, typename Plain<V>::type>; };
template<class T> struct Plain<ets::Set<T>> { using type = ets::Set<typename Plain<T>::type>; };
template<class T> struct Plain<ets::Task<T>> { using type = ets::Task<typename Plain<T>::type>; };
template<class T> struct Plain<RestOf<T>> { using type = RestOf<typename Plain<T>::type>; };
template<class R, class... A> struct Plain<Fn<R(A...)>> { using type = Fn<typename Plain<R>::type(typename Plain<A>::type...)>; };
template<class D> using plain_t = typename Plain<D>::type;

template<class T> struct is_task : std::false_type {};
template<class T> struct is_task<ets::Task<T>> : std::true_type { using value_type = T; };
template<class T> struct is_generator : std::false_type {};
template<class T, class N> struct is_generator<ets::Generator<T, N>> : std::true_type { using value_type = T; };
template<class T> struct is_array_body : std::false_type {};
template<class T> struct is_array_body<std::vector<T>> : std::true_type { static constexpr bool fixed = false; };
template<class T, std::size_t N> struct is_array_body<std::array<T, N>> : std::true_type { static constexpr bool fixed = true; };
template<class T> struct is_tuple_body : std::false_type {};
template<class... T> struct is_tuple_body<std::tuple<T...>> : std::true_type {};
template<class T> struct is_map_body : std::false_type {};
template<class K, class V> struct is_map_body<ets::Map<K, V>> : std::true_type { using key = K; using mapped = V; };
template<class T> struct is_set_body : std::false_type {};
template<class T> struct is_set_body<ets::Set<T>> : std::true_type { using key = T; };
template<class T> struct is_std_function : std::false_type {};
template<class R, class... A> struct is_std_function<std::function<R(A...)>> : std::true_type { using fn = Fn<R(A...)>; };
template<class T> concept BodyValue = is_array_body<T>::value || is_tuple_body<T>::value || is_map_body<T>::value || is_set_body<T>::value;
template<class T> concept ObjectRef = requires { requires T::shared_object; };
template<class T> concept SumValue = !InspectRecord<T> && requires(const T& value) { value.data.index(); };
template<class T> concept BoxSum = SumValue<T> && InspectInterface<T>;
template<class T> concept OwnedPointer = requires(const T& value) { *value; value.get(); typename T::element_type; } && !handle<T>;

template<class D> Any any_from(const plain_t<D>& value);
template<class D> bool any_into(const Any& value, plain_t<D>& out, Miss& miss);
template<class T> Any any_promise(ets::Task<T> task);  // ets_any_async.hpp
template<class D> plain_t<D> any_task(Any value);
template<class D> std::string any_label();

[[noreturn]] inline void any_mismatch(const Miss& miss, const std::string& where) {
    any_error("se esperaba " + miss.wanted + (miss.path.empty() ? "" : " en " + (miss.path[0] == '.' ? miss.path.substr(1) : miss.path)) + " y hay " + miss.found + (where.empty() ? "" : " (" + where + ")"));
}
template<class D> plain_t<D> any_to(const Any& value, const char* where = "") {
    if constexpr (is_task<plain_t<D>>::value) { if (value.tag() != Tag::Promise) { Miss miss; miss.fail("Promise", value); any_mismatch(miss, where); } return any_task<D>(value); }
    else { plain_t<D> out{}; Miss miss; if (!any_into<D>(value, out, miss)) [[unlikely]] any_mismatch(miss, where);
    return out; }
}
template<> inline double any_to<double>(const Any& value, const char* where) { if (value.tag() == Tag::Number) [[likely]] return value.number;
Miss miss; miss.fail("number", value); any_mismatch(miss, where); }

// La tabla de operaciones de un cuerpo compartido (array, tupla, Map, Set).
template<class D> const AnyType* any_body_type(bool record = false) {
    using T = plain_t<D>; static const auto make = [](bool record) {
        AnyType out{Tag::Other, &plain_id<T>};
        out.show = [](InspectContext& ctx, Head* head, int depth) { head->strong.up(); return inspect_custom<Rc<T>>::show(ctx, Rc<T>::adopt(head), depth); };
        if constexpr (is_array_body<D>::value) {
            using E = typename D::value_type; out.tag = Tag::Array;
            out.size = [](void* body) { return static_cast<T*>(body)->size(); };
            out.at = [](void* body, std::size_t at) { const T& items = *static_cast<T*>(body); return at < items.size() ? any_from<E>(items[at]) : Any(); };
            out.put = [](void* body, std::size_t at, const Any& value) { T& items = *static_cast<T*>(body); plain_t<E> made = any_to<E>(value, "elemento de un array con tipo");
                if (at < items.size()) items[at] = std::move(made); else if constexpr (!is_array_body<T>::fixed) { if (at > items.size()) any_error("un array de " + any_label<E>() + " no puede tener huecos");
                items.push_back(std::move(made)); } else any_error("el array tiene un tamaño fijo"); };
            if constexpr (!is_array_body<T>::fixed) out.splice = [](void* body, std::size_t from, std::size_t remove, const Any* added, std::size_t count) { T& items = *static_cast<T*>(body); T fresh; fresh.reserve(count); for (std::size_t k = 0; k < count; ++k) fresh.push_back(any_to<E>(added[k], "elemento de un array con tipo"));
            items.erase(items.begin() + from, items.begin() + from + remove); items.insert(items.begin() + from, std::make_move_iterator(fresh.begin()), std::make_move_iterator(fresh.end())); };
        } else if constexpr (is_tuple_body<D>::value) {
            out.tag = Tag::Array; out.size = [](void*) { return std::tuple_size_v<T>; };
            out.at = [](void* body, std::size_t at) { Any found; [&]<std::size_t... I>(std::index_sequence<I...>) { ((I == at ? void(found = any_from<std::tuple_element_t<I, D>>(std::get<I>(*static_cast<T*>(body)))) : void()), ...); }(std::make_index_sequence<std::tuple_size_v<T>>{}); return found; };
            out.put = [](void* body, std::size_t at, const Any& value) { if (at >= std::tuple_size_v<T>) any_error("la tupla tiene un tamaño fijo");
            [&]<std::size_t... I>(std::index_sequence<I...>) { ((I == at ? void(std::get<I>(*static_cast<T*>(body)) = any_to<std::tuple_element_t<I, D>>(value, "elemento de una tupla")) : void()), ...); }(std::make_index_sequence<std::tuple_size_v<T>>{}); };
        } else if constexpr (is_map_body<D>::value || is_set_body<D>::value) {
            constexpr bool map = is_map_body<D>::value; using K = typename std::conditional_t<map, is_map_body<D>, is_set_body<D>>::key; out.tag = map ? record ? Tag::Object : Tag::Map : Tag::Set; out.record = record;
            out.size = [](void* body) { return static_cast<T*>(body)->size(); }; out.clear = [](void* body) { static_cast<T*>(body)->clear(); }; out.pin = [](void* body, bool on) { if (on) static_cast<T*>(body)->pin(); else static_cast<T*>(body)->unpin(); };
            out.erase = [](void* body, const Any& key) { plain_t<K> made{}; Miss miss; return any_into<K>(key, made, miss) && static_cast<T*>(body)->removeKey(made); };
            out.find = [](void* body, const Any& key, Any* value) { plain_t<K> made{}; Miss miss; if (!any_into<K>(key, made, miss)) return false;
            const T& table = *static_cast<T*>(body); if constexpr (map) { auto entry = table.get(made); if (entry && value) *value = any_from<typename is_map_body<D>::mapped>(*entry);
            return entry.has_value(); } else return table.has(made); };
            out.store = [](void* body, const Any& key, const Any& value) { T& table = *static_cast<T*>(body); if constexpr (map) table.set(any_to<K>(key, "clave de un Map con tipo"), any_to<typename is_map_body<D>::mapped>(value, "valor de un Map con tipo")); else table.add(any_to<K>(key, "elemento de un Set con tipo")); };
            out.step = [](void* body, std::size_t& at, Any& key, Any& value) { T& table = *static_cast<T*>(body); if (!table.seek(at)) return false;
            const auto& entry = table.slot(at++); if constexpr (map) { key = any_from<K>(entry.first); value = any_from<typename is_map_body<D>::mapped>(entry.second); } else { key = any_from<K>(entry); value = key; } return true; };
        }
        return out;
    };
    static const AnyType plain = make(false);
    if constexpr (is_map_body<D>::value) if constexpr (std::is_same_v<typename is_map_body<D>::key, std::string>) { static const AnyType object = make(true); if (record) return &object; }
    return &plain;
}
template<class T> const AnyType* any_opaque_type() { static const AnyType out{Tag::Other, &plain_id<T>}; return &out; }

// Los campos de una clase, con el tipo a la vista si el generador lo da (ets_typed).
template<class T, class F> void any_fields(T& object, F&& visit) {
    if constexpr (requires { object.ets_typed([]<class D>(const char*, std::type_identity<D>, auto&) {}); }) object.ets_typed([&]<class D>(const char* name, std::type_identity<D>, auto& field) { visit(name, std::type_identity<D>{}, field); });
    else object.ets_fields([&](const char* name, auto& field) { visit(name, std::type_identity<std::remove_cvref_t<decltype(field.get())>>{}, field); });
}
template<class T> concept Failure = requires(const T& value) { value.name; } || requires { requires T::ets_error; };
template<class O> const AnyClass& any_class() {
    static const AnyClass made = [] {
        AnyClass out; if constexpr (requires { O::ets_class; }) out.name = O::ets_class; else out.name = ObjectClass<O>::name;
        out.methods = any_methods<O>(); int parts = 0;
        alignas(O) static char probe[sizeof(O)]; O& object = *reinterpret_cast<O*>(probe);
        any_fields(object, [&]<class D>(const char* name, std::type_identity<D>, auto& field) {
            using F = std::remove_reference_t<decltype(field)>; AnyMember item{name, static_cast<std::size_t>(reinterpret_cast<char*>(&field) - probe), nullptr, nullptr, false};
            const std::string_view key = name; if (key == "name" || key == "message" || key == "cause") ++parts;
            if constexpr (inspect_optional<plain_t<D>>::value) { if constexpr (requires { O::ets_optional; }) item.optional = std::string_view(O::ets_optional).find("," + std::string(name) + ",") != std::string_view::npos; else item.optional = !*out.name; }
            if constexpr (std::is_copy_constructible_v<plain_t<D>>) {
                item.load = [](const void* at) { return any_from<D>(static_cast<const F*>(at)->get()); };
                item.store = [](void* at, const Any& value, const std::string& name) {
                    plain_t<D> made{}; Miss miss;
                    if (!any_into<D>(value, made, miss)) [[unlikely]]
                        any_mismatch(miss, "campo '" + name + "'");
                    static_cast<F*>(at)->set(std::move(made));
                };
            } else { item.load = [](const void*) -> Any { any_error("ese campo tiene dueño y no se puede leer desde un any"); }; item.store = [](void*, const Any&, const std::string&) { any_error("ese campo tiene dueño y no se puede cambiar desde un any"); }; }
            out.members.push_back(std::move(item));
        });
        out.error = parts == 3; return out;
    }();
    return made;
}
template<class O> const AnyType* any_object_type() {
    static const AnyType out = [] { AnyType made{Tag::Object, &plain_id<O>}; made.members = &any_class<O>;
        made.show = [](InspectContext& ctx, Head* head, int depth) { if constexpr (ObjectClass<O>::id != 0) { head->strong.up(); return inspect_custom<Ref>::show(ctx, Ref::adopt(head), depth); } else return inspect_value(ctx, static_cast<Block<O>*>(head)->value, depth); }; return made; }();
    return &out;
}
template<class F> struct FnTable;
template<class R, class... A> struct FnTable<Fn<R(A...)>> {
    using T = plain_t<Fn<R(A...)>>;
    template<class P> static plain_t<P> argument(const Any* args, std::size_t count, std::size_t at) {
        if constexpr (is_rest<P>::value) { using Q = typename is_rest<P>::type; std::vector<Any> rest; for (std::size_t k = at; k < count; ++k) rest.push_back(args[k]);
        return RestOf<plain_t<Q>>(any_to<Q>(any_list(std::move(rest)), ("argumento " + std::to_string(at + 1)).c_str())); }
        else if constexpr (is_task<plain_t<P>>::value) return any_to<P>(at < count ? args[at] : Any(), "argumento");
        else { plain_t<P> out{}; Miss miss; static const Any missing; if (!any_into<P>(at < count ? args[at] : missing, out, miss)) any_mismatch(miss, "argumento " + std::to_string(at + 1));
        return out; }
    }
    static Any call(Head* head, const Any* args, std::size_t count) {
        T function; function.head = head; head->strong.up();
        return [&]<std::size_t... I>(std::index_sequence<I...>) -> Any {
            if constexpr (std::is_void_v<R>) { function(argument<A>(args, count, I)...); return Any(); }
            else if constexpr (is_task<plain_t<R>>::value) return any_promise(function(argument<A>(args, count, I)...));
            else return any_from<R>(function(argument<A>(args, count, I)...));
        }(std::index_sequence_for<A...>{});
    }
};
template<class D> const AnyType* any_fn_type() {
    using T = plain_t<D>; static const AnyType out = [] { AnyType made{Tag::Function, &plain_id<T>}; made.call = &FnTable<D>::call; made.identity = [](Head* head) -> const void* { T function; function.head = head; head->strong.up(); return function.identity(); }; made.show = [](InspectContext&, Head*, int) { return std::string("[Function (anonymous)]"); }; return made; }();
    return &out;
}
struct AnyCursor { Any source, key, value; std::size_t at = 0; bool keys = false, pinned = false; std::vector<Any> held; AnyCursor() = default; AnyCursor(AnyCursor&& other) noexcept : source(std::move(other.source)), key(std::move(other.key)), value(std::move(other.value)), at(other.at), keys(other.keys), pinned(std::exchange(other.pinned, false)), held(std::move(other.held)) {} ~AnyCursor() { if (pinned) source.type->pin(source.body(), false); } };
template<class T> const AnyType* any_generator_type() {
    static const AnyType out = [] { AnyType made{Tag::Iterator, &plain_id<T>}; made.step = [](void* body, std::size_t&, Any& key, Any& value) { T& generator = *static_cast<T*>(body); if (!generator.advance()) return false;
    value = any_from<typename is_generator<T>::value_type>(generator.value()); key = value; return true; }; made.show = [](InspectContext&, Head*, int) { return std::string("Object [Generator] {}"); }; return made; }();
    return &out;
}
template<class D> Any any_from(const plain_t<D>& value) {
    using T = plain_t<D>;
    if constexpr (std::is_same_v<T, Any>) return value;
    else if constexpr (is_rest<D>::value) return any_from<typename is_rest<D>::type>(value);
    else if constexpr (std::is_same_v<T, bool>) return Any(value);
    else if constexpr (std::is_same_v<T, Boolean>) return Any(value.value);
    else if constexpr (std::is_arithmetic_v<T>) return Any(static_cast<double>(value));
    else if constexpr (std::is_same_v<T, std::string>) return Any(value);
    else if constexpr (std::is_same_v<T, ets::BigInt>) return any_box(&bigint_type, value);
    else if constexpr (std::is_same_v<T, ets::Symbol>) return any_box(&symbol_type, value);
    else if constexpr (std::is_same_v<T, std::nullptr_t>) return Any::null();
    else if constexpr (inspect_optional<T>::value) { if (value.isPresent()) { if constexpr (requires { typename D::value_type; }) return any_from<typename D::value_type>(value.value()); else return any_from<std::remove_cvref_t<decltype(std::declval<D&>().value())>>(value.value()); } return value.isNull() ? Any::null() : Any(); }
    else if constexpr (ObjectRef<T>) { if (!value) return Any();
    const AnyType* type = nullptr; visit_object(value, [&](auto& object) { type = any_object_type<std::remove_cvref_t<decltype(object)>>(); }); if (!type) any_error("un objeto de una clase que no se puede usar como any");
    return Any::share(type, value.head); }
    else if constexpr (is_rc<T>::value) { if (!value) return Any();
    bool record = false; if constexpr (requires { (*value).record; }) record = (*value).record;
    if constexpr (BodyValue<typename T::element_type>) return Any::share(any_body_type<typename D::element_type>(record), value.head); else return Any::share(any_opaque_type<typename T::element_type>(), value.head); }
    else if constexpr (is_fn<T>::value) return value ? Any::share(any_fn_type<D>(), value.head) : Any();
    else if constexpr (is_std_function<T>::value) { if (!value) return Any();
    return any_from<typename is_std_function<T>::fn>(typename is_std_function<T>::fn(value)); }
    else if constexpr (BodyValue<T>) { bool record = false; if constexpr (requires { value.record; }) record = value.record;
    return any_box(any_body_type<D>(record), value); }
    else if constexpr (is_generator<T>::value) return any_box(any_generator_type<T>(), value);
    else if constexpr (InspectRecord<T>) return any_box(any_object_type<T>(), value);
    else if constexpr (SumValue<T>) return std::visit([](const auto& part) -> Any { using P = std::remove_cvref_t<decltype(part)>; if constexpr (std::is_same_v<P, std::monostate>) return Any(); else if constexpr (requires { part.ref(); }) return any_from<Ref>(part.ref()); else if constexpr (requires { typename P::value_type; part.get(); }) return any_from<typename P::value_type>(part.get()); else return any_from<P>(part); }, value.data);
    else if constexpr (OwnedPointer<T>) { if (!value) return Any();
    if constexpr (std::is_copy_constructible_v<std::remove_cv_t<typename T::element_type>>) return any_from<std::remove_cv_t<typename T::element_type>>(*value); else any_error("un valor con dueño no se puede guardar en un any"); }
    else if constexpr (std::is_copy_constructible_v<T>) return any_box(any_opaque_type<T>(), value);
    else any_error("un valor con dueño no se puede guardar en un any");
}
// Una promesa se mueve: solo hay una.
template<class D> Any any_from_moved(plain_t<D> value) { if constexpr (is_task<plain_t<D>>::value) return any_promise(std::move(value)); else return any_from<D>(value); }

// ---- De any a C++: any_into<D>(any, destino, por qué no) ----
template<class T> std::string any_class_name() { std::string name = ObjectClass<T>::name; if constexpr (requires { T::ets_class; }) name = T::ets_class;
if (!name.empty()) return name;
std::string fields; any_fields(*static_cast<T*>(nullptr), [&]<class D>(const char* key, std::type_identity<D>, auto&) { fields += (fields.empty() ? "" : ", ") + std::string(key); }); return "{ " + fields + " }"; }
template<class D> std::string any_label() {
    using T = plain_t<D>;
    if constexpr (std::is_same_v<T, bool> || std::is_same_v<T, Boolean>) return "boolean"; else if constexpr (std::is_arithmetic_v<T>) return "number"; else if constexpr (std::is_same_v<T, std::string>) return "string"; else if constexpr (std::is_same_v<T, ets::BigInt>) return "bigint";
    else if constexpr (std::is_same_v<T, Any>) return "any"; else if constexpr (inspect_optional<T>::value) return any_label<std::remove_cvref_t<decltype(std::declval<D&>().value())>>() + " | undefined";
    else if constexpr (requires { typename D::object_types; }) return []<class... C>(std::tuple<C...>*) -> std::string { std::string all; if constexpr (sizeof...(C) > 0 && sizeof...(C) <= 3) ((all += (all.empty() ? "" : " | ") + any_class_name<std::remove_pointer_t<C>>()), ...);
    return all.empty() ? "un objeto" : all; }(static_cast<typename D::object_types*>(nullptr));
    else if constexpr (is_rc<T>::value) return any_label<typename D::element_type>(); else if constexpr (is_array_body<T>::value) return any_label<typename D::value_type>() + "[]"; else if constexpr (is_tuple_body<T>::value) return "una tupla de " + std::to_string(std::tuple_size_v<T>); else if constexpr (is_map_body<T>::value) return "Map"; else if constexpr (is_set_body<T>::value) return "Set";
    else if constexpr (is_fn<T>::value || is_std_function<T>::value) return "una función"; else if constexpr (is_task<T>::value) return "Promise"; else if constexpr (InspectRecord<T>) return any_class_name<T>(); else return "otro tipo";
}
// Los campos de `object` salen de los de `value`. En un objeto sin ese campo, solo vale si admite undefined.
template<class O> bool any_fill(const Any& value, O& object, Miss& miss) {
    bool fits = true;
    any_fields(object, [&]<class D>(const char* name, std::type_identity<D>, auto& field) {
        if (!fits) return;
        if constexpr (std::is_copy_constructible_v<plain_t<D>>) { plain_t<D> part{}; if (any_into<D>(any_get(value, name), part, miss)) field.set(std::move(part)); else { miss.at(std::string(".") + name); fits = false; } } else fits = miss.fail("un campo sin dueño", value);
    });
    return fits;
}
// El mismo objeto con su tipo: el diccionario pasa a ser una vista suya.
template<class C> bool any_build(const Any& value, Ref& out, Miss& miss) { C object{}; if (!any_fill(value, object, miss)) return false;
out = Ref::make(std::move(object)); return true; }
template<class D> bool any_object_into(const Any& value, plain_t<D>& out, Miss& miss) {
    const Any* view = seen_as(value); const Any& it = view ? *view : value; if (it.tag() != Tag::Object) return miss.fail(any_label<D>(), value);
    if (it.type != &dict_type && !it.type->record) {
        if constexpr (requires { typename D::object_types; }) { bool known = false; [&]<class... C>(std::tuple<C...>*) { ((known = known || it.head->typeId() == ObjectClass<std::remove_pointer_t<C>>::id || class_covers<std::remove_pointer_t<C>>(it.head->typeId())), ...); }(static_cast<typename D::object_types*>(nullptr)); if (!known) return miss.fail(any_label<D>(), value); }
        it.head->strong.up(); out = Ref::adopt(it.head); return true;
    }
    if constexpr (requires { typename D::object_types; }) {
        bool done = false; bool first = true; Miss closest; if (view) { closest.wanted = any_label<D>(); closest.found = any_kind(it); }
        else [&]<class... C>(std::tuple<C...>*) { ([&] { if (done) return;
        Miss why; if (any_build<std::remove_pointer_t<C>>(value, out, why)) done = true; else if (first) { closest = why; first = false; } }(), ...); }(static_cast<typename D::object_types*>(nullptr));
        if (!done) { if (closest.wanted.empty()) return miss.fail(any_label<D>(), value);
        miss = closest; return false; }
        if (value.type == &dict_type) as_dict(value).real = any_from<Ref>(out);
        return true;
    } else return miss.fail("un objeto de una clase", value);
}
template<class D> bool any_body_into(const Any& input, plain_t<D>& out, Miss& miss) {
    using T = plain_t<D>; const Any& value = real(input);
    if (value.heap() && value.type->plain == &plain_id<T>) { out = *static_cast<T*>(value.body()); return true; }
    if constexpr (is_array_body<D>::value || is_tuple_body<D>::value) {
        if (value.tag() != Tag::Array) return miss.fail(any_label<D>(), input);
        const std::size_t size = value.type->size(value.body());
        if constexpr (is_tuple_body<D>::value) { bool fits = true; [&]<std::size_t... I>(std::index_sequence<I...>) { (([&] { if (!fits) return;
        if (!any_into<std::tuple_element_t<I, D>>(value.type->at(value.body(), I), std::get<I>(out), miss)) { miss.at("[" + std::to_string(I) + "]"); fits = false; } }()), ...); }(std::make_index_sequence<std::tuple_size_v<D>>{}); return fits; }
        else {
            if constexpr (is_array_body<D>::fixed) { if (out.size() != size) return miss.fail(any_label<D>() + " de " + std::to_string(out.size()), input); } else out.reserve(size);
            for (std::size_t at = 0; at < size; ++at) { plain_t<typename D::value_type> item{}; if (!any_into<typename D::value_type>(value.type->at(value.body(), at), item, miss)) { miss.at("[" + std::to_string(at) + "]"); return false; } if constexpr (is_array_body<D>::fixed) out[at] = std::move(item); else out.push_back(std::move(item)); }
            return true;
        }
    } else if constexpr (is_map_body<D>::value) {
        using V = typename is_map_body<D>::mapped; using K = typename is_map_body<D>::key;
        if (value.tag() == Tag::Object) { if constexpr (std::is_same_v<K, std::string>) { out.record = true; for (const std::string& key : any_keys(value)) { plain_t<V> item{}; if (!any_into<V>(any_get(value, key), item, miss)) { miss.at("." + key); return false; } out.set(key, std::move(item)); } return true; } else return miss.fail("Map", input); }
        if (value.tag() != Tag::Map) return miss.fail("Map", input);
        std::size_t at = 0; Any key, item;
        while (value.type->step(value.body(), at, key, item)) { plain_t<K> k{}; plain_t<V> v{}; if (!any_into<K>(key, k, miss) || !any_into<V>(item, v, miss)) return false;
        out.set(k, std::move(v)); } return true;
    } else { if (value.tag() != Tag::Set) return miss.fail("Set", input);
    std::size_t at = 0; Any key, item; while (value.type->step(value.body(), at, key, item)) { plain_t<typename is_set_body<D>::key> k{}; if (!any_into<typename is_set_body<D>::key>(key, k, miss)) return false;
    out.add(k); } return true; }
}
template<class R, class... A> void any_function_into(const Any& value, Fn<plain_t<R>(plain_t<A>...)>& out, std::type_identity<Fn<R(A...)>>) {
    out = Fn<plain_t<R>(plain_t<A>...)>([value](plain_t<A>... args) -> plain_t<R> {
        std::vector<Any> given; given.reserve(sizeof...(A)); ([&] { if constexpr (is_rest<A>::value) { for (Any& item : any_items(any_from<A>(args))) given.push_back(std::move(item)); } else given.push_back(any_from<A>(args)); }(), ...);
        Any result = any_invoke(value, given.data(), given.size()); if constexpr (!std::is_void_v<R>) return any_to<R>(result, "lo que devuelve la función");
    }, any_identity(value));
}
template<class D> bool any_into(const Any& value, plain_t<D>& out, Miss& miss) {
    using T = plain_t<D>;
    if constexpr (std::is_same_v<T, Any>) { out = value; return true; }
    else if constexpr (std::is_same_v<T, bool>) { if (value.tag() != Tag::Boolean) return miss.fail("boolean", value);
    out = value.flag; return true; }
    else if constexpr (std::is_same_v<T, Boolean>) { if (value.tag() != Tag::Boolean) return miss.fail("boolean", value);
    out.value = value.flag; return true; }
    else if constexpr (std::is_arithmetic_v<T>) { if (value.tag() != Tag::Number) return miss.fail("number", value);
    if constexpr (std::is_integral_v<T>) if (std::trunc(value.number) != value.number) return miss.fail("un entero", value);
    out = static_cast<T>(value.number); return true; }
    else if constexpr (std::is_same_v<T, std::string>) { if (value.tag() != Tag::String) return miss.fail("string", value);
    out = value.text(); return true; }
    else if constexpr (std::is_same_v<T, ets::BigInt>) { if (value.tag() != Tag::BigInt) return miss.fail("bigint", value);
    out = value.big(); return true; }
    else if constexpr (std::is_same_v<T, ets::Symbol>) { if (value.tag() != Tag::Symbol) return miss.fail("symbol", value);
    out = *static_cast<const ets::Symbol*>(value.body()); return true; }
    else if constexpr (inspect_optional<T>::value) {
        if (value.tag() == Tag::Undefined) { out = T::none(); return true; } if (value.tag() == Tag::Null) { out = T::null(); return true; }
        using U = std::remove_cvref_t<decltype(std::declval<D&>().value())>; plain_t<U> inner{}; if (!any_into<U>(value, inner, miss)) return false;
        out = T::some(std::move(inner)); return true;
    }
    else if constexpr (ObjectRef<T>) return any_object_into<D>(value, out, miss);
    else if constexpr (is_rc<T>::value) {
        using B = typename D::element_type; using P = typename T::element_type; const Any* view = seen_as(value); const Any& it = view ? *view : real(value);
        if (it.heap() && it.type->plain == &plain_id<P>) { it.head->strong.up(); out = T::adopt(it.head); return true; }
        if constexpr (!BodyValue<P>) return miss.fail("otro tipo", value);
        else {
            // Un array o un Map que ya tiene otro tipo no puede ser a la vez este.
            if (it.type != &list_type && it.type != &dict_type && it.type != &table_type && it.type != &unique_type && it.tag() != Tag::Other) { if (it.tag() == Tag::Array && it.type->size(it.body()) != 0) { P probe{}; if (!any_body_into<B>(value, probe, miss)) return false; } return miss.fail(any_label<B>() + " (ya tiene otro tipo de elementos)", value); }
            P body{}; if (!any_body_into<B>(value, body, miss)) return false;
            out = T::make(std::move(body));
            if (it.type == &list_type) { List& list = as_list(value); list.items.clear(); list.real = any_from<D>(out); } else if (it.type == &dict_type) as_dict(value).real = any_from<D>(out);
            return true;
        }
    }
    else if constexpr (is_fn<T>::value) { if (value.tag() != Tag::Function) return miss.fail("una función", value);
    if (value.type->plain == &plain_id<T>) { value.head->strong.up(); out = T(); out.head = value.head; return true; } any_function_into(value, out, std::type_identity<D>{}); return true; }
    else if constexpr (is_std_function<T>::value) { using F = typename is_std_function<T>::fn; F made; if (!any_into<F>(value, made, miss)) return false;
    out = made; return true; }
    else if constexpr (BodyValue<T>) return any_body_into<D>(value, out, miss);
    else if constexpr (InspectRecord<T>) { if (value.heap() && value.type->plain == &plain_id<T>) { out = static_cast<Block<T>*>(value.head)->value; return true; } if (value.tag() != Tag::Object) return miss.fail(any_label<T>(), value);
    return any_fill(value, out, miss); }
    else if constexpr (SumValue<T>) {
        bool done = false; Miss first;
        [&]<class... V>(std::type_identity<std::variant<V...>>) { ([&] {
            if (done) return;
            if constexpr (std::is_same_v<V, std::monostate>) return;
            else if constexpr (requires { typename V::value_type; std::declval<V&>().get(); }) { if (value.heap() && value.type->plain == &plain_id<typename V::value_type>) { out.data.template emplace<V>(static_cast<Block<typename V::value_type>*>(value.head)->value); done = true; } }
            else { V part{}; Miss why; if (any_into<V>(value, part, why)) { out.data = std::move(part); done = true; } else if (first.wanted.empty()) first = why; else if (first.path.empty()) first.wanted += " | " + why.wanted; }
        }(), ...); 
        if (!done && value.tag() == Tag::Object) ([&] { if (done) return;
        if constexpr (requires { typename V::value_type; std::declval<V&>().get(); }) { typename V::value_type part{}; Miss why; if (any_into<typename V::value_type>(value, part, why)) { out.data.template emplace<V>(std::move(part)); done = true; } else if (first.wanted.empty()) first = why; } }(), ...); }(std::type_identity<decltype(out.data)>{});
        if (!done) { if (first.wanted.empty()) return miss.fail("otro objeto", value);
        miss = first; if (miss.path.empty()) miss.found = any_kind(value); } return done;
    }
    else if constexpr (OwnedPointer<T> && std::is_copy_constructible_v<T>) { if (value.nullish()) return miss.fail("un objeto", value);
    using E = std::remove_cv_t<typename T::element_type>; if constexpr (std::is_default_constructible_v<E> && std::is_constructible_v<T, std::shared_ptr<E>>) { E made{}; if (!any_into<E>(value, made, miss)) return false;
    out = T(std::make_shared<E>(std::move(made))); return true; } else return miss.fail("otro tipo", value); }
    else if constexpr (std::is_copy_assignable_v<T>) { if (!value.heap() || value.type->plain != &plain_id<T>) return miss.fail("otro tipo", value);
    out = static_cast<Block<T>*>(value.head)->value; return true; }
    else return miss.fail("un valor con dueño", value);
}
// ¿Es de esa clase? instanceof y las uniones.
template<class D> bool any_instance(const Any& value) {
    const Any* view = seen_as(value); const Any& it = view ? *view : value;
    if constexpr (requires { typename D::object_types; }) { if (it.tag() != Tag::Object || it.type == &dict_type || it.type->record) return false;
    bool known = false; [&]<class... C>(std::tuple<C...>*) { ((known = known || it.head->typeId() == ObjectClass<std::remove_pointer_t<C>>::id || class_covers<std::remove_pointer_t<C>>(it.head->typeId())), ...); }(static_cast<typename D::object_types*>(nullptr)); return known; }
    else if constexpr (BoxSum<D>) { bool known = false; [&]<class... V>(std::type_identity<std::variant<V...>>) { ([&] { if constexpr (requires { typename V::value_type; std::declval<V&>().get(); }) known = known || (it.heap() && it.type->plain == &plain_id<typename V::value_type>); }(), ...); }(std::type_identity<decltype(std::declval<D&>().data)>{}); return known; }
    else return it.heap() && it.type->plain == &plain_id<plain_t<D>>;
}
inline bool any_is(const Any& value, std::string_view kind) {
    if (kind == "array") return value.tag() == Tag::Array;
    if (kind == "map") return value.tag() == Tag::Map;
    if (kind == "set") return value.tag() == Tag::Set;
    if (kind == "error") return value.tag() == Tag::Object && value.type->members && value.type->members().error;
    if (kind == "undefined") return value.tag() == Tag::Undefined;
    if (kind == "null") return value.tag() == Tag::Null;
    if (kind == "nullish") return value.nullish();
    return value.tag() >= Tag::Array;  // object
}

// ---- Texto y números ----
inline std::string number_text(double value) { return value == 0 ? "0" : js_number(value); }
inline Any any_primitive(const Any& value);
inline std::string any_text(const Any& value) {
    switch (value.tag()) {
        case Tag::Undefined: return "undefined"; case Tag::Null: return "null"; case Tag::Boolean: return value.flag ? "true" : "false"; case Tag::Number: return number_text(value.number); case Tag::BigInt: return value.big().toString(); case Tag::String: return value.text();
        case Tag::Symbol: any_error("Cannot convert a Symbol value to a string");
        case Tag::Array: { const Any& it = real(value); std::string out; const std::size_t size = it.type->size(it.body()); for (std::size_t at = 0; at < size; ++at) { if (at) out += ',';
        const Any item = it.type->at(it.body(), at); if (!item.nullish()) out += any_text(item); } return out; }
        case Tag::Map: return "[object Map]"; case Tag::Set: return "[object Set]"; case Tag::Promise: return "[object Promise]"; case Tag::Function: return "function () { [native code] }"; case Tag::Iterator: return "[object Generator]";
        default: break;
    }
    if (value.type->members) { const AnyClass& own = value.type->members(); if (const AnyMethod* method = own.method("toString")) return any_text(method->call(value, nullptr, 0));
    if (own.error) { const std::string name = any_text(any_get(value, "name")), message = any_text(any_get(value, "message")); return message.empty() ? name : name + ": " + message; } }
    else if (const Any made = any_get(value, "toString"); made.tag() == Tag::Function && made.type != &bound_type) return any_text(any_invoke(made, nullptr, 0));
    return "[object Object]";
}
inline double any_number(const Any& value) {
    switch (value.tag()) { case Tag::Undefined: return std::nan(""); case Tag::Null: return 0; case Tag::Boolean: return value.flag ? 1 : 0; case Tag::Number: return value.number; case Tag::BigInt: any_error("Cannot convert a BigInt value to a number"); case Tag::Symbol: any_error("Cannot convert a Symbol value to a number"); case Tag::String: return to_number(value.text()); default: return any_number(any_primitive(value)); }
}
// Number(x), que sí acepta un bigint.
inline double any_as_number(const Any& value) { return value.tag() == Tag::BigInt ? to_number(value.big().toString()) : any_number(value); }
inline Any any_primitive(const Any& value) {
    if (value.tag() < Tag::Array) return value;
    if (value.tag() == Tag::Object) { if (value.type->members) { if (const AnyMethod* method = value.type->members().method("valueOf")) { Any out = method->call(value, nullptr, 0); if (out.tag() < Tag::Array) return out; } } else if (const Any made = any_get(value, "valueOf"); made.tag() == Tag::Function && made.type != &bound_type) { Any out = any_invoke(made, nullptr, 0); if (out.tag() < Tag::Array) return out; } }
    return Any(any_text(value));
}
inline bool any_loose(const Any& a, const Any& b) {  // ==
    if (a.nullish() || b.nullish()) return a.nullish() && b.nullish();
    if (a.tag() == b.tag()) return any_same(a, b);
    if (a.tag() >= Tag::Array && b.tag() >= Tag::Array) return any_same(a, b);
    const Any x = any_primitive(a), y = any_primitive(b); if (x.tag() == y.tag()) return any_same(x, y);
    if (x.tag() == Tag::Symbol || y.tag() == Tag::Symbol) return false;
    return any_as_number(x) == any_as_number(y);
}
enum class Op : std::uint8_t { Add, Sub, Mul, Div, Mod, Pow, And, Or, Xor, Shl, Shr, Ushr, Lt, Gt, Le, Ge, Same, Differ, Equal, Unequal };
inline std::int32_t any_int(double value) { if (!std::isfinite(value)) return 0;
double rest = std::fmod(std::trunc(value), 4294967296.0); if (rest < 0) rest += 4294967296.0;
return static_cast<std::int32_t>(static_cast<std::uint32_t>(rest)); }
inline Any any_big(Op op, const ets::BigInt& a, const ets::BigInt& b) {
    switch (op) { case Op::Add: return any_from<ets::BigInt>(a + b); case Op::Sub: return any_from<ets::BigInt>(a - b); case Op::Mul: return any_from<ets::BigInt>(a * b); case Op::Div: return any_from<ets::BigInt>(a / b); case Op::Mod: return any_from<ets::BigInt>(a % b); case Op::Pow: return any_from<ets::BigInt>(ets::bigint_pow(a, b)); case Op::Lt: return Any(a < b); case Op::Gt: return Any(b < a); case Op::Le: return Any(!(b < a)); case Op::Ge: return Any(!(a < b)); default: any_error("ese operador no se puede usar con un bigint"); }
}
[[gnu::noinline]] inline Any any_slow_binary(Op op, const Any& left, const Any& right) {
    if (op == Op::Same) return Any(any_same(left, right));
    if (op == Op::Differ) return Any(!any_same(left, right));
    if (op == Op::Equal) return Any(any_loose(left, right));
    if (op == Op::Unequal) return Any(!any_loose(left, right));
    const Any a = any_primitive(left), b = any_primitive(right); const bool texts = a.tag() == Tag::String && b.tag() == Tag::String;
    if (op == Op::Add && (a.tag() == Tag::String || b.tag() == Tag::String)) return Any(any_text(a) + any_text(b));
    if (texts && op >= Op::Lt) return Any(op == Op::Lt ? a.text() < b.text() : op == Op::Gt ? a.text() > b.text() : op == Op::Le ? a.text() <= b.text() : a.text() >= b.text());
    if (a.tag() == Tag::BigInt || b.tag() == Tag::BigInt) { if (a.tag() == b.tag()) return any_big(op, a.big(), b.big());
    if (op < Op::Lt) any_error("Cannot mix BigInt and other types, use explicit conversions"); }
    const double x = any_as_number(a), y = any_as_number(b);
    switch (op) { case Op::Add: return Any(x + y); case Op::Sub: return Any(x - y); case Op::Mul: return Any(x * y); case Op::Div: return Any(x / y); case Op::Mod: return Any(remainder(x, y)); case Op::Pow: return Any(power(x, y)); case Op::And: return Any(static_cast<double>(any_int(x) & any_int(y))); case Op::Or: return Any(static_cast<double>(any_int(x) | any_int(y))); case Op::Xor: return Any(static_cast<double>(any_int(x) ^ any_int(y)));
        case Op::Shl: return Any(static_cast<double>(static_cast<std::int32_t>(static_cast<std::uint32_t>(any_int(x)) << (any_int(y) & 31)))); case Op::Shr: return Any(static_cast<double>(any_int(x) >> (any_int(y) & 31))); case Op::Ushr: return Any(static_cast<double>(static_cast<std::uint32_t>(any_int(x)) >> (any_int(y) & 31)));
        case Op::Lt: return Any(x < y); case Op::Gt: return Any(x > y); case Op::Le: return Any(x <= y); default: return Any(x >= y); }
}
template<Op op> inline Any any_binary(const Any& a, const Any& b) {
    if (a.tag() == Tag::Number && b.tag() == Tag::Number) [[likely]] {
        const double x = a.number, y = b.number;
        if constexpr (op == Op::Add) return Any(x + y); else if constexpr (op == Op::Sub) return Any(x - y); else if constexpr (op == Op::Mul) return Any(x * y); else if constexpr (op == Op::Div) return Any(x / y); else if constexpr (op == Op::Lt) return Any(x < y); else if constexpr (op == Op::Gt) return Any(x > y); else if constexpr (op == Op::Le) return Any(x <= y); else if constexpr (op == Op::Ge) return Any(x >= y); else if constexpr (op == Op::Same || op == Op::Equal) return Any(x == y); else if constexpr (op == Op::Differ || op == Op::Unequal) return Any(x != y);
    }
    return any_slow_binary(op, a, b);
}
template<Op op> inline bool any_test(const Any& a, const Any& b) { if constexpr (op == Op::Same) return any_same(a, b); else if constexpr (op == Op::Differ) return !any_same(a, b); else return any_binary<op>(a, b).flag; }
inline Any any_negate(const Any& value) { const Any it = any_primitive(value); return it.tag() == Tag::BigInt ? any_from<ets::BigInt>(ets::BigInt(0) - it.big()) : Any(-any_number(it)); }
inline Any any_plus(const Any& value) { return Any(any_number(value)); }
inline Any any_invert(const Any& value) { return Any(static_cast<double>(~any_int(any_number(value)))); }
// x++: un number, o el bigint que hubiera.
inline Any any_numeric(const Any& value) { const Any it = any_primitive(value); return it.tag() == Tag::BigInt ? it : Any(any_number(it)); }
inline Any any_increment(const Any& value) { return value.tag() == Tag::BigInt ? any_from<ets::BigInt>(value.big() + ets::BigInt(1)) : Any(any_number(value) + 1); }
inline Any any_decrement(const Any& value) { return value.tag() == Tag::BigInt ? any_from<ets::BigInt>(value.big() - ets::BigInt(1)) : Any(any_number(value) - 1); }
inline const Any& any_freeze(const Any& value) { return value; }
template<class T> struct Held { T value; operator T&() { return value; } };
template<class T> Held<T> any_hold(T value) { return Held<T>{std::move(value)}; }

// ---- Campos ----
// Una lectura o llamada escrita en el programa: recuerda dónde está ese nombre en la última clase.
struct AnySite { std::string name; const char* text = ""; const AnyType* type = nullptr; const AnyMember* member = nullptr; };
inline bool any_index_key(std::string_view key, std::size_t& at) { if (key.empty() || key.size() > 10 || (key[0] == '0' && key.size() > 1)) return false;
at = 0; for (const char c : key) { if (c < '0' || c > '9') return false;
at = at * 10 + (c - '0'); } return at < 4294967295u; }
struct AnyBound { Any self; const AnyMethod* method; std::string name; };
inline Any any_bind(const Any& self, const AnyMethod* method, std::string name) { return any_box(&bound_type, AnyBound{self, method, std::move(name)}); }
inline const AnyType bigint_type{Tag::BigInt, &plain_id<ets::BigInt>}, symbol_type{Tag::Symbol, &plain_id<ets::Symbol>}, string_type{Tag::String, &plain_id<std::string>};
[[gnu::noinline]] inline Any any_missing(const Any& object, const std::string& key) {
    if (object.tag() == Tag::Undefined || object.tag() == Tag::Null) any_error("Cannot read properties of " + std::string(object.tag() == Tag::Null ? "null" : "undefined") + " (reading '" + key + "')");
    return Any();
}
extern const std::vector<std::string_view> text_methods, list_methods, map_methods, set_methods, number_methods, object_methods, function_methods;
inline bool any_has_method(const Any& object, const std::string& key) {
    const auto& own = object.tag() == Tag::String ? text_methods : object.tag() == Tag::Array ? list_methods : object.tag() == Tag::Map ? map_methods : object.tag() == Tag::Set ? set_methods : object.tag() == Tag::Number ? number_methods : object.tag() == Tag::Function ? function_methods : object_methods;
    for (const auto name : own) if (name == key) return true;
    for (const auto name : object_methods) if (name == key) return true;
    return false;
}
inline Any any_get(const Any& object, const std::string& key) {
    const Any* view = seen_as(object);
    if (object.type == &dict_type) {
        if (view) { if (view->type->record ? any_get(*view, key).tag() != Tag::Undefined : view->type->members().member(key) != nullptr) return any_get(*view, key); }
        if (const auto found = as_dict(object).entries.get(key)) return *found;
        if (view && !view->type->record) return any_get(*view, key);
        if (key == "constructor") { const Any made = any_dict(); as_dict(made).entries.set("name", Any(std::string("Object"))); return made; }
        return any_has_method(object, key) ? any_bind(object, nullptr, key) : Any();
    }
    const Any& it = real(object); std::size_t at = 0;
    switch (it.tag()) {
        case Tag::Object: {
            if (it.type->record) { Any found; if (it.type->find(it.body(), Any(key), &found)) return found;
            return any_has_method(it, key) ? any_bind(it, nullptr, key) : Any(); }
            const AnyClass& own = it.type->members(); if (const AnyMember* member = own.member(key)) return member->load(static_cast<char*>(it.body()) + member->offset);
            if (const AnyMethod* method = own.method(key)) { if (!method->call) any_error("el método '" + key + "' de " + own.name + " no se puede usar así: escríbelo por su nombre (x." + key + ")");
            return any_bind(it, method, key); }
            if (const AnyMethod* getter = own.method("get " + key)) { const Any alive(it); return getter->call(alive, nullptr, 0); }
            if (key == "constructor") { const Any made = any_dict(); as_dict(made).entries.set("name", Any(std::string(*own.name ? own.name : "Object"))); return made; }
            if (own.error && key == "stack") return Any(any_text(it) + "\n    at <anonymous>");
            break;
        }
        case Tag::String: if (key == "length") return Any(ets::length(it.text()));
        if (any_index_key(key, at)) return any_index(it, Any(static_cast<double>(at)));
        break;
        case Tag::Array: if (key == "length") return Any(static_cast<double>(it.type->size(it.body())));
        if (any_index_key(key, at)) return it.type->at(it.body(), at);
        break;
        case Tag::Map: case Tag::Set: if (key == "size") return Any(static_cast<double>(it.type->size(it.body())));
        break;
        case Tag::Function: if (key == "name") return Any(std::string());
        break;
        case Tag::Undefined: case Tag::Null: return any_missing(it, key);
        default: break;
    }
    return any_has_method(it, key) ? any_bind(it, nullptr, key) : Any();
}
inline Any any_get(AnySite& site, const Any& object) {
    if (site.type == object.type) [[likely]] return site.member->load(static_cast<char*>(object.body()) + site.member->offset);
    if (object.tag() == Tag::Object && object.type->members) if (const AnyMember* member = object.type->members().member(site.name)) {
#ifndef ETS_ATOMIC_REFS
        site.member = member; site.type = object.type;
#endif
        return member->load(static_cast<char*>(object.body()) + member->offset);
    }
    return any_get(object, site.name);
}
[[noreturn]] inline void any_no_field(const Any& object, const std::string& key) { any_error("no se puede añadir el campo '" + key + "': " + any_kind(object) + " no lo declara"); }
inline void any_set(const Any& object, const std::string& key, const Any& value) {
    if (object.type == &dict_type) { const Any* view = seen_as(object); if (view && (view->type->record || view->type->members().member(key))) { any_set(*view, key, value); if (!as_dict(object).entries.has(key)) as_dict(object).entries.set(key, Any()); } else as_dict(object).entries.set(key, value);
    return; }
    const Any& it = real(object); std::size_t at = 0;
    switch (it.tag()) {
        case Tag::Object: { if (it.type->record) { it.type->store(it.body(), Any(key), value); return; } const AnyMember* member = it.type->members().member(key);
            if (const AnyMethod* setter = member ? nullptr : it.type->members().method("set " + key)) { const Any alive(it); setter->call(alive, &value, 1); return; }
            if (!member) any_no_field(it, key);
        member->store(static_cast<char*>(it.body()) + member->offset, value, key); return; }
        case Tag::Array: if (key == "length") { const std::size_t size = it.type->size(it.body()); const double wanted = any_number(value); if (!std::isfinite(wanted) || wanted < 0.0 || wanted > 4294967295.0 || std::floor(wanted) != wanted) any_error("RangeError: Invalid array length"); if (wanted <= static_cast<double>(size) && it.type->splice) it.type->splice(it.body(), static_cast<std::size_t>(wanted), size - static_cast<std::size_t>(wanted), nullptr, 0); else { if (it.type != &list_type) any_error("un array con tipo no puede tener huecos");
        as_list(it).items.resize(static_cast<std::size_t>(wanted)); } return; }
            if (any_index_key(key, at)) { it.type->put(it.body(), at, value); return; } any_no_field(it, key);
        case Tag::Undefined: case Tag::Null: any_error("Cannot set properties of " + std::string(it.tag() == Tag::Null ? "null" : "undefined") + " (setting '" + key + "')");
        default: any_no_field(it, key);
    }
}
inline void any_set(AnySite& site, const Any& object, const Any& value) {
    if (site.type == object.type) [[likely]]
        return site.member->store(static_cast<char*>(object.body()) + site.member->offset, value, site.name);
#ifndef ETS_ATOMIC_REFS
    if (object.tag() == Tag::Object && object.type->members)
        if (const AnyMember* member = object.type->members().member(site.name)) { site.member = member; site.type = object.type; }
#endif
    any_set(object, site.name, value);
}
inline std::string any_key(const Any& key) { if (key.tag() == Tag::Symbol) any_error("un symbol no sirve de clave de un any");
return any_text(key); }
inline Any any_index(const Any& object, const Any& key) {
    if (key.tag() == Tag::Number) {
        const Any& it = real(object); const double at = key.number;
        if (it.tag() == Tag::Array) return at >= 0 && at == std::trunc(at) && at < static_cast<double>(it.type->size(it.body())) ? it.type->at(it.body(), static_cast<std::size_t>(at)) : Any();
        if (it.tag() == Tag::String) { if (!(at >= 0 && at == std::trunc(at) && at < ets::length(it.text()))) return Any();
        return Any(string_charAt(it.text(), at)); }
    }
    return any_get(object, any_key(key));
}
inline void any_put(const Any& object, const Any& key, const Any& value) { const Any& it = real(object); if (it.tag() == Tag::Array && key.tag() == Tag::Number && key.number >= 0 && key.number == std::trunc(key.number)) it.type->put(it.body(), static_cast<std::size_t>(key.number), value); else any_set(object, any_key(key), value); }
inline void any_sort_keys(std::vector<std::string>& keys) {  // los índices primero, en orden, como en JavaScript
    std::size_t at = 0; bool mixed = false; for (const auto& key : keys) if (any_index_key(key, at)) mixed = true;
    if (!mixed) return;
    std::vector<std::pair<std::size_t, std::string>> numbers; std::vector<std::string> rest; for (auto& key : keys) if (any_index_key(key, at)) numbers.emplace_back(at, std::move(key)); else rest.push_back(std::move(key));
    std::sort(numbers.begin(), numbers.end()); keys.clear(); for (auto& item : numbers) keys.push_back(std::move(item.second));
    for (auto& key : rest) keys.push_back(std::move(key));
}
inline std::vector<std::string> any_keys(const Any& object) {
    std::vector<std::string> out; const Any* view = seen_as(object);
    if (object.type == &dict_type) { for (const auto& entry : as_dict(object).entries.data()) { if (view && view->type->record && any_get(*view, entry.first).tag() == Tag::Undefined && !view->type->find(view->body(), Any(entry.first), nullptr)) continue;
    out.push_back(entry.first); } if (view) for (const std::string& key : any_keys(*view)) if (!as_dict(object).entries.has(key)) out.push_back(key);
    any_sort_keys(out); return out; }
    const Any& it = real(object);
    switch (it.tag()) {
        case Tag::Object: if (it.type->record) { std::size_t at = 0; Any key, value; while (it.type->step(it.body(), at, key, value)) out.push_back(any_text(key));
        any_sort_keys(out); return out; }
            // Un campo opcional que nadie ha escrito no existe; en un Error, name, message y cause no se enumeran.
            { const AnyClass& own = it.type->members(); for (const auto& member : own.members) { if (own.error && (member.name == "name" || member.name == "message" || member.name == "cause")) continue;
            if (member.optional && member.load(static_cast<char*>(it.body()) + member.offset).tag() == Tag::Undefined) continue;
            out.push_back(member.name); } } return out;
        case Tag::Array: for (std::size_t at = 0; at < it.type->size(it.body()); ++at) out.push_back(std::to_string(at));
        return out;
        case Tag::String: for (std::size_t at = 0; at < static_cast<std::size_t>(ets::length(it.text())); ++at) out.push_back(std::to_string(at));
        return out;
        default: return out;
    }
}
inline bool any_owns(const Any& object, const std::string& key) { if (object.type == &dict_type) { if (as_dict(object).entries.has(key)) return true; } const Any& it = real(object); if (it.tag() == Tag::Object && it.type->record) return it.type->find(it.body(), Any(key), nullptr);
for (const std::string& name : any_keys(object)) if (name == key) return true;
return it.tag() == Tag::Array && key == "length"; }
// "campo" in x
inline bool any_has(const Any& key, const Any& object) {
    if (object.tag() < Tag::Array) any_error("Cannot use 'in' operator to search for '" + any_text(key) + "' in " + any_text(object));
    const std::string name = any_key(key); if (any_owns(object, name)) return true;
    const Any* view = seen_as(object); const Any& it = view ? *view : real(object); if (it.type->members) { const AnyClass& own = it.type->members(); if (own.method(name) || own.method("get " + name) || own.method("set " + name)) return true;
    if (const AnyMember* member = own.member(name)) return !member->optional; } return any_has_method(it, name);
}
inline bool any_delete(const Any& object, const Any& key) {
    const std::string name = any_key(key); const Any* view = seen_as(object); if (object.type == &dict_type) { as_dict(object).entries.removeKey(name); if (!view) return true; }
    const Any& it = view ? *view : real(object); if (it.nullish()) any_error("Cannot convert undefined or null to object");
    if (it.tag() == Tag::Object && it.type->record) { it.type->erase(it.body(), Any(name)); return true; }
    if (it.tag() == Tag::Object && it.type->members) { if (const AnyMember* member = it.type->members().member(name)) { if (!member->optional) any_error("no se puede borrar '" + name + "': " + any_kind(it) + " lo declara siempre");
    member->store(static_cast<char*>(it.body()) + member->offset, Any(), name); } return true; }
    std::size_t at = 0; if (it.tag() == Tag::Array && any_index_key(name, at) && at < it.type->size(it.body())) it.type->put(it.body(), at, Any());
    return true;
}

// ---- Recorrido ----
inline Any any_iter(const Any& source, bool keys, const char* text = "") {
    AnyCursor made; made.keys = keys; const Any& it = real(source); made.source = it;
    if (keys) { if (!it.nullish()) for (std::string& key : any_keys(source)) made.held.emplace_back(std::move(key)); }
    else if (it.tag() == Tag::String) { const std::string& text = it.text(); for (std::size_t at = 0; at < text.size();) { const unsigned char c = text[at]; const std::size_t size = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4; made.held.emplace_back(text.substr(at, size)); at += size; } made.keys = true; }
    else if (it.tag() == Tag::Map || it.tag() == Tag::Set) { it.type->pin(it.body(), true); made.pinned = true; }
    else if (it.tag() != Tag::Array && it.tag() != Tag::Iterator) any_error((*text ? std::string(text) : it.nullish() ? any_text(it) : it.tag() == Tag::Object ? "object" : any_text(it)) + " is not iterable");
    return any_box(&cursor_type, std::move(made));
}
inline bool any_step(const Any& cursor) {
    AnyCursor& now = *static_cast<AnyCursor*>(cursor.body()); if (now.keys) { if (now.at >= now.held.size()) return false;
    now.value = now.held[now.at++]; return true; }
    const Any& it = now.source; if (it.tag() == Tag::Array) { const Any& list = real(it); if (now.at >= list.type->size(list.body())) return false;
    now.value = list.type->at(list.body(), now.at++); return true; }
    Any key, value; if (!it.type->step(it.body(), now.at, key, value)) return false;
    now.value = it.tag() == Tag::Map ? any_list({key, value}) : value; return true;
}
inline Any any_current(const Any& cursor) { return static_cast<AnyCursor*>(cursor.body())->value; }
inline std::vector<Any> any_items(const Any& source) { const Any& it = real(source); if (it.type == &list_type) return as_list(it).items;
std::vector<Any> out; const Any cursor = any_iter(source, false); while (any_step(cursor)) out.push_back(any_current(cursor));
return out; }
// const { a } = x y const [a] = x: x tiene que poder dar lo que se le pide.
inline Any any_destructure(const Any& value, const char* first, const char* source) {
    const std::string text = std::strncmp(source, "__", 2) == 0 ? any_text(value.nullish() ? value : Any()) : std::string(source);
    if (std::strcmp(first, "[]") == 0) { const Tag tag = value.tag(); if (tag != Tag::Array && tag != Tag::String && tag != Tag::Map && tag != Tag::Set && tag != Tag::Iterator) any_error((tag == Tag::Undefined ? "undefined" : text.empty() || text == "(intermediate value)" ? tag == Tag::Object ? "object" : any_text(value) : text) + " is not iterable" + (tag == Tag::Undefined ? " (cannot read property Symbol(Symbol.iterator))" : ""));
    if (tag != Tag::Array) return any_list(any_items(value)); }
    else if (value.nullish()) any_error(*first == 0 ? "Cannot destructure '" + text + "' as it is " + any_text(value) + "." : "Cannot destructure property '" + std::string(first) + "' of '" + text + "' as it is " + any_text(value) + ".");
    return value;
}
// [a, ...b]: el patrón dice qué se expande.
template<class... T> Any any_array(const char* shape, T&&... parts) { std::vector<Any> out; out.reserve(sizeof...(T)); std::size_t at = 0; ([&] { if (shape[at++] == 's') { for (Any& item : any_items(parts)) out.push_back(std::move(item)); } else out.push_back(std::forward<T>(parts)); }(), ...); return any_list(std::move(out)); }
inline void any_spread(const Any& target, const Any& source) { if (source.nullish()) return;
for (const std::string& key : any_keys(source)) as_dict(target).entries.set(key, any_get(source, key)); }
inline Any any_rest(const Any& source, const std::vector<std::string>& taken) { const Any out = any_dict(); if (source.nullish()) any_missing(source, "");
for (const std::string& key : any_keys(source)) if (std::find(taken.begin(), taken.end(), key) == taken.end()) as_dict(out).entries.set(key, any_get(source, key));
return out; }
inline Any any_tail(const Any& source, std::size_t from) { std::vector<Any> items = any_items(source); items.erase(items.begin(), items.begin() + std::min(from, items.size())); return any_list(std::move(items)); }
inline Any any_key_list(const Any& object) { if (object.nullish()) any_error("Cannot convert undefined or null to object");
std::vector<Any> out; for (std::string& key : any_keys(object)) out.emplace_back(std::move(key));
return any_list(std::move(out)); }
inline Any any_value_list(const Any& object) { if (object.nullish()) any_error("Cannot convert undefined or null to object");
std::vector<Any> out; for (const std::string& key : any_keys(object)) out.push_back(any_get(object, key));
return any_list(std::move(out)); }
inline Any any_entry_list(const Any& object) { if (object.nullish()) any_error("Cannot convert undefined or null to object");
std::vector<Any> out; for (const std::string& key : any_keys(object)) out.push_back(any_list({Any(key), any_get(object, key)}));
return any_list(std::move(out)); }
inline Any any_assign(const Any& target, const std::vector<Any>& sources) { for (const Any& source : sources) if (!source.nullish()) for (const std::string& key : any_keys(source)) any_set(target, key, any_get(source, key));
return target; }
inline Any any_from_entries(const Any& entries) { const Any out = any_dict(); for (const Any& entry : any_items(entries)) as_dict(out).entries.set(any_key(any_index(entry, Any(0.0))), any_index(entry, Any(1.0)));
return out; }
inline Any any_new_map(const Any& entries) { Table made; if (!entries.nullish()) for (const Any& entry : any_items(entries)) made.set(any_index(entry, Any(0.0)), any_index(entry, Any(1.0)));
return any_box(&table_type, std::move(made)); }
inline Any any_new_set(const Any& items) { Unique made; if (!items.nullish()) for (const Any& item : any_items(items)) made.add(item);
return any_box(&unique_type, std::move(made)); }
template<class... T> Any any_object(std::initializer_list<const char*> names, T&&... parts) { const Any out = any_dict(); auto name = names.begin(); ([&] { const char* key = *name++; if (key[0] == '.' && !std::strcmp(key, "...")) any_spread(out, parts); else as_dict(out).entries.set(key, std::forward<T>(parts)); }(), ...); return out; }

// ---- Llamadas ----
inline Any any_invoke(const Any& function, const Any* args, std::size_t count, const char* name) {
    if (function.tag() != Tag::Function) any_error((name && *name ? std::string(name) : function.tag() == Tag::Object ? "object" : any_text(function)) + " is not a function");
    if (function.type == &bound_type) { const Any alive(function); const AnyBound& bound = *static_cast<AnyBound*>(function.body()); if (bound.method) return bound.method->call(bound.self, args, count);
    return any_method(bound.self, bound.name, args, count, bound.name.c_str()); }
    return function.type->call(function.head, args, count);
}
inline Any any_invoke(const Any& function, std::initializer_list<Any> args) { return any_invoke(function, args.begin(), args.size()); }
template<class... T> Any any_call(const char* text, const Any& function, const T&... args) { const std::array<Any, sizeof...(T) + 1> given{Any(args)...}; return any_invoke(function, given.data(), sizeof...(T), text); }
inline Any any_apply(const char* text, const Any& function, const Any& args) { const std::vector<Any> given = any_items(args); return any_invoke(function, given.data(), given.size(), text); }
inline const Any& any_arg(const Any* args, std::size_t count, std::size_t at) { static const Any missing; return at < count ? args[at] : missing; }
template<class P> plain_t<P> any_parameter(const Any* args, std::size_t count, std::size_t at) { return FnTable<Fn<void()>>::template argument<P>(args, count, at); }

inline double any_position(const Any& value, double size, double fallback) { if (value.tag() == Tag::Undefined) return fallback;
double at = any_number(value); at = at != at ? 0 : std::trunc(at); return at < 0 ? std::max(0.0, size + at) : std::min(at, size); }
inline const std::vector<std::string_view> object_methods{"hasOwnProperty", "toString", "valueOf", "toLocaleString", "propertyIsEnumerable"};
inline const std::vector<std::string_view> function_methods{"call", "apply", "bind"};
inline const std::vector<std::string_view> number_methods{"toFixed", "toPrecision", "toExponential"};
inline const std::vector<std::string_view> map_methods{"get", "set", "has", "delete", "clear", "forEach", "keys", "values", "entries"};
inline const std::vector<std::string_view> set_methods{"add", "has", "delete", "clear", "forEach", "keys", "values", "entries"};
inline const std::vector<std::string_view> text_methods{"charAt", "charCodeAt", "codePointAt", "at", "includes", "startsWith", "endsWith", "indexOf", "lastIndexOf", "slice", "substring", "substr", "toUpperCase", "toLowerCase", "trim", "trimStart", "trimEnd", "padStart", "padEnd", "repeat", "concat", "split", "replace", "replaceAll", "localeCompare", "match"};
inline const std::vector<std::string_view> list_methods{"push", "pop", "shift", "unshift", "slice", "splice", "concat", "join", "reverse", "sort", "toSorted", "toReversed", "fill", "indexOf", "lastIndexOf", "includes", "find", "findLast", "findIndex", "findLastIndex", "filter", "map", "flatMap", "flat", "forEach", "some", "every", "reduce", "reduceRight", "at", "keys", "values", "entries"};
inline void any_flatten(std::vector<Any>& out, const Any& source, double depth) { for (Any& item : any_items(source)) if (item.tag() == Tag::Array && depth >= 1) any_flatten(out, item, depth - 1); else out.push_back(std::move(item)); }
inline void any_sort(std::vector<Any>& items, const Any& compare) {
    // undefined va al final, sin preguntar al comparador.
    const auto middle = std::stable_partition(items.begin(), items.end(), [](const Any& item) { return item.tag() != Tag::Undefined; });
    if (compare.tag() == Tag::Undefined) { std::stable_sort(items.begin(), middle, [](const Any& a, const Any& b) { return any_text(a) < any_text(b); }); return; }
    // Por mezcla: un comparador que no es coherente no puede salirse del array.
    std::vector<Any> from(items.begin(), middle), to(from.size()); const std::size_t size = from.size();
    for (std::size_t width = 1; width < size; width *= 2) { for (std::size_t low = 0; low < size; low += 2 * width) { std::size_t a = low, b = std::min(low + width, size), at = low; const std::size_t end = b, last = std::min(low + 2 * width, size); while (a < end && b < last) { if (any_number(any_invoke(compare, {from[a], from[b]})) > 0) to[at++] = from[b++]; else to[at++] = from[a++]; } while (a < end) to[at++] = from[a++];
    while (b < last) to[at++] = from[b++]; } std::swap(from, to); }
    std::move(from.begin(), from.end(), items.begin());
}
inline Any any_list_method(const Any& self, const std::string& name, const Any* args, std::size_t count) {
    const AnyType* type = self.type; void* body = self.body(); const std::size_t size = type->size(body); const Any& first = any_arg(args, count, 0); const Any alive(self);
    const auto at = [&](std::size_t k) { return real(self).type->at(real(self).body(), k); }; const auto now = [&] { return real(self).type->size(real(self).body()); };
    const auto call = [&](std::size_t k, const Any& item) { return any_invoke(first, {item, Any(static_cast<double>(k)), self}); };
    const auto splice = [&](std::size_t from, std::size_t remove, const Any* added, std::size_t total) { if (!type->splice) any_error("el array tiene un tamaño fijo");
    type->splice(body, from, remove, added, total); };
    const auto callback = [&] { if (first.tag() != Tag::Function) any_error((first.tag() == Tag::Object ? "#<Object>" : any_text(first)) + " is not a function"); };
    switch (name[0]) {
        case 'p': if (name == "push") { splice(size, 0, args, count); return Any(static_cast<double>(size + count)); } if (name == "pop") { if (size == 0) return Any();
        Any last = at(size - 1); splice(size - 1, 1, nullptr, 0); return last; } break;
        case 'u': if (name == "unshift") { splice(0, 0, args, count); return Any(static_cast<double>(size + count)); } break;
        case 'j': if (name == "join") { const std::string gap = first.tag() == Tag::Undefined ? "," : any_text(first); std::string out; for (std::size_t k = 0; k < size; ++k) { if (k) out += gap;
        const Any item = at(k); if (!item.nullish()) out += any_text(item); } return Any(std::move(out)); } break;
        case 'm': if (name == "map") { callback(); std::vector<Any> out; out.reserve(size); for (std::size_t k = 0; k < size; ++k) out.push_back(call(k, at(k)));
        return any_list(std::move(out)); } break;
        case 'a': if (name == "at") { double k = any_number(first); k = k != k ? 0 : std::trunc(k); if (k < 0) k += static_cast<double>(size);
        return k >= 0 && k < static_cast<double>(size) ? at(static_cast<std::size_t>(k)) : Any(); } break;
        case 'c': if (name == "concat") { std::vector<Any> out = any_items(self); for (std::size_t k = 0; k < count; ++k) if (args[k].tag() == Tag::Array) { for (Any& item : any_items(args[k])) out.push_back(std::move(item)); } else out.push_back(args[k]);
        return any_list(std::move(out)); } break;
        case 'e': if (name == "every") { callback(); for (std::size_t k = 0; k < size && k < now(); ++k) if (!any_truthy(call(k, at(k)))) return Any(false);
        return Any(true); } if (name == "entries") { std::vector<Any> out; for (std::size_t k = 0; k < size; ++k) out.push_back(any_list({Any(static_cast<double>(k)), at(k)}));
        return any_list(std::move(out)); } break;
        case 'k': if (name == "keys") { std::vector<Any> out; for (std::size_t k = 0; k < size; ++k) out.emplace_back(static_cast<double>(k));
        return any_list(std::move(out)); } break;
        case 'v': if (name == "values") return any_list(any_items(self));
        if (name == "valueOf") return self;
        break;
        case 'i': if (name == "includes") { for (std::size_t k = 0; k < size; ++k) if (at(k) == first) return Any(true);
        return Any(false); } if (name == "indexOf") { for (std::size_t k = static_cast<std::size_t>(any_position(any_arg(args, count, 1), static_cast<double>(size), 0)); k < size; ++k) if (any_same(at(k), first)) return Any(static_cast<double>(k));
        return Any(-1.0); } break;
        case 'l': if (name == "lastIndexOf") { for (std::size_t k = size; k-- > 0;) if (any_same(at(k), first)) return Any(static_cast<double>(k));
        return Any(-1.0); } break;
        case 'f':
            if (name == "forEach") { callback(); for (std::size_t k = 0; k < size && k < now(); ++k) call(k, at(k));
            return Any(); }
            if (name == "filter") { callback(); std::vector<Any> out; for (std::size_t k = 0; k < size && k < now(); ++k) { Any item = at(k); if (any_truthy(call(k, item))) out.push_back(std::move(item)); } return any_list(std::move(out)); }
            if (name == "find" || name == "findIndex") { callback(); for (std::size_t k = 0; k < size; ++k) { Any item = at(k); if (any_truthy(call(k, item))) return name == "find" ? item : Any(static_cast<double>(k)); } return name == "find" ? Any() : Any(-1.0); }
            if (name == "findLast" || name == "findLastIndex") { callback(); for (std::size_t k = size; k-- > 0;) { Any item = at(k); if (any_truthy(call(k, item))) return name == "findLast" ? item : Any(static_cast<double>(k)); } return name == "findLast" ? Any() : Any(-1.0); }
            if (name == "flatMap") { callback(); std::vector<Any> out; for (std::size_t k = 0; k < size; ++k) { Any item = call(k, at(k)); if (item.tag() == Tag::Array) { for (Any& part : any_items(item)) out.push_back(std::move(part)); } else out.push_back(std::move(item)); } return any_list(std::move(out)); }
            if (name == "flat") { std::vector<Any> out; any_flatten(out, self, first.tag() == Tag::Undefined ? 1 : any_number(first)); return any_list(std::move(out)); }
            if (name == "fill") { const std::size_t from = static_cast<std::size_t>(any_position(any_arg(args, count, 1), static_cast<double>(size), 0)), to = static_cast<std::size_t>(any_position(any_arg(args, count, 2), static_cast<double>(size), static_cast<double>(size))); for (std::size_t k = from; k < to; ++k) type->put(body, k, first);
            return self; } break;
        case 's':
            if (name == "slice") { const std::size_t from = static_cast<std::size_t>(any_position(first, static_cast<double>(size), 0)), to = static_cast<std::size_t>(any_position(any_arg(args, count, 1), static_cast<double>(size), static_cast<double>(size))); std::vector<Any> out; for (std::size_t k = from; k < to; ++k) out.push_back(at(k));
            return any_list(std::move(out)); }
            if (name == "shift") { if (size == 0) return Any();
            Any head = at(0); splice(0, 1, nullptr, 0); return head; }
            if (name == "some") { callback(); for (std::size_t k = 0; k < size && k < now(); ++k) if (any_truthy(call(k, at(k)))) return Any(true);
            return Any(false); }
            if (name == "splice") { const std::size_t from = static_cast<std::size_t>(any_position(first, static_cast<double>(size), 0)); const std::size_t remove = count == 0 ? 0 : count == 1 ? size - from : static_cast<std::size_t>(std::min(std::max(0.0, any_number(args[1])), static_cast<double>(size - from))); std::vector<Any> out; for (std::size_t k = 0; k < remove; ++k) out.push_back(at(from + k));
            splice(from, remove, count > 2 ? args + 2 : nullptr, count > 2 ? count - 2 : 0); return any_list(std::move(out)); }
            if (name == "sort") { std::vector<Any> items = any_items(self); any_sort(items, first); for (std::size_t k = 0; k < items.size() && k < now(); ++k) real(self).type->put(real(self).body(), k, items[k]);
            return self; } break;
        case 'r':
            if (name == "reverse") { std::vector<Any> items = any_items(self); for (std::size_t k = 0; k < size; ++k) type->put(body, k, items[size - 1 - k]);
            return self; }
            if (name == "reduce" || name == "reduceRight") { callback(); const bool back = name == "reduceRight"; std::size_t k = 0; Any total; if (count > 1) total = args[1]; else { if (size == 0) any_error("Reduce of empty array with no initial value");
            total = at(back ? size - 1 : 0); k = 1; } for (; k < size; ++k) { const std::size_t place = back ? size - 1 - k : k; total = any_invoke(first, {total, at(place), Any(static_cast<double>(place)), self}); } return total; } break;
        case 't': if (name == "toSorted") { std::vector<Any> items = any_items(self); any_sort(items, first); return any_list(std::move(items)); } if (name == "toReversed") { std::vector<Any> items = any_items(self); std::reverse(items.begin(), items.end()); return any_list(std::move(items)); } if (name == "toString") return Any(any_text(self));
        break;
        default: break;
    }
    return Any();
}
inline Any any_split(const std::string& text, const Any& gap, const Any& limit) {
    if (gap.tag() >= Tag::Array) any_error("split sobre un any solo admite un texto: convierte antes el valor a string");
    std::vector<Any> out; if (gap.tag() == Tag::Undefined) { out.emplace_back(text); return any_list(std::move(out)); } for (std::string& part : string_split(text, any_text(gap))) out.emplace_back(std::move(part));
if (limit.tag() != Tag::Undefined && out.size() > static_cast<std::size_t>(any_number(limit))) out.resize(static_cast<std::size_t>(any_number(limit)));
return any_list(std::move(out)); }
inline Any any_replace(const std::string& text, const Any& from, const Any& to, bool all) {
    if (from.tag() != Tag::String) any_error("replace sobre un any solo admite un texto: convierte antes el valor a string");
    const std::string& key = from.text(); std::string out; std::size_t at = 0;
    while (true) { const std::size_t next = text.find(key, at); if (next == std::string::npos) break;
    out.append(text, at, next - at); if (to.tag() == Tag::Function) out += any_text(any_invoke(to, {from, Any(static_cast<double>(ets::length(text.substr(0, next)))), Any(text)})); else { const std::string made = any_text(to); for (std::size_t k = 0; k < made.size(); ++k) if (made[k] == '$' && k + 1 < made.size() && (made[k + 1] == '$' || made[k + 1] == '&')) { out += made[k + 1] == '$' ? "$" : key; ++k; } else out += made[k]; } at = next + key.size(); if (!all) break;
    if (key.empty()) { if (at >= text.size()) return Any(out);
    out += text[at++]; } }
    out.append(text, at, std::string::npos); return Any(std::move(out));
}
inline Any any_text_method(const Any& self, const std::string& name, const Any* args, std::size_t count) {
    const std::string text = self.text(); const Any& first = any_arg(args, count, 0); const Any& second = any_arg(args, count, 1); const double size = ets::length(text);
    if (name == "toUpperCase" || name == "toLocaleUpperCase") return Any(string_toUpperCase(text));
    if (name == "toLowerCase" || name == "toLocaleLowerCase") return Any(string_toLowerCase(text));
    if (name == "trim") return Any(string_trim(text));
    if (name == "trimStart") return Any(string_trimStart(text));
    if (name == "trimEnd") return Any(string_trimEnd(text));
    if (name == "includes") return Any(second.tag() == Tag::Undefined ? text.find(any_text(first)) != std::string::npos : string_indexOf(text, any_text(first), any_position(second, size, 0)) >= 0);
    if (name == "startsWith" && count < 2) return Any(text.starts_with(any_text(first)));
    if (name == "endsWith" && count < 2) return Any(text.ends_with(any_text(first)));
    if (name == "startsWith") return Any(string_slice(text, any_position(second, size, 0), size).starts_with(any_text(first)));
    if (name == "endsWith") return Any(string_slice(text, 0, any_position(second, size, size)).ends_with(any_text(first)));
    if (name == "indexOf") return Any(string_indexOf(text, any_text(first), any_position(second, size, 0)));
    if (name == "lastIndexOf") return Any(string_lastIndexOf(text, any_text(first)));
    if (name == "slice") { const double from = any_position(first, size, 0), to = any_position(second, size, size); return Any(from < to ? string_slice(text, from, to) : std::string()); }
    if (name == "substring") { const auto clamp = [&](const Any& value, double fallback) { if (value.tag() == Tag::Undefined) return fallback;
    const double at = any_number(value); return at != at ? 0.0 : std::min(std::max(0.0, std::trunc(at)), size); }; const double a = clamp(first, 0), b = clamp(second, size); return Any(string_slice(text, std::min(a, b), std::max(a, b))); }
    if (name == "substr") { const double from = any_position(first, size, 0), long_ = second.tag() == Tag::Undefined ? size - from : std::min(std::max(0.0, any_number(second)), size - from); return Any(string_slice(text, from, from + long_)); }
    if (name == "charAt") { const double at = first.tag() == Tag::Undefined ? 0 : any_number(first); return Any(at >= 0 && at < size ? string_charAt(text, at) : std::string()); } if (name == "at") { double at = std::trunc(any_number(first)); if (at < 0) at += size;
    return at >= 0 && at < size ? Any(string_charAt(text, at)) : Any(); }
    if (name == "charCodeAt" || name == "codePointAt") { const double at = first.tag() == Tag::Undefined ? 0 : any_number(first); if (!(at >= 0 && at < size)) return name == "codePointAt" ? Any() : Any(std::nan(""));
    return Any(static_cast<double>(name == "codePointAt" ? string_codePointAt(text, at).value() : string_charCodeAt(text, at))); }
    if (name == "split") return any_split(text, first, second);
    if (name == "replace" || name == "replaceAll") return any_replace(text, first, second, name == "replaceAll");
    if (name == "repeat") { const double times = any_number(first); if (!(times >= 0) || std::isinf(times)) any_error("Invalid count value: " + any_text(first));
    std::string out; for (double k = 1; k <= times; ++k) out += text;
    return Any(std::move(out)); }
    if (name == "padStart" || name == "padEnd") { const std::string fill = second.tag() == Tag::Undefined ? " " : any_text(second); return Any(name == "padStart" ? string_padStart(text, any_number(first), fill) : string_padEnd(text, any_number(first), fill)); } if (name == "concat") { std::string out = text; for (std::size_t k = 0; k < count; ++k) out += any_text(args[k]);
    return Any(std::move(out)); }
    if (name == "localeCompare") return Any(string_localeCompare(text, any_text(first)));
    return Any();
}
inline Any any_table_method(const Any& self, const std::string& name, const Any* args, std::size_t count) {
    const AnyType* type = self.type; void* body = self.body(); const Any& first = any_arg(args, count, 0); const bool map = self.tag() == Tag::Map;
    if (map && name == "get") { Any found; type->find(body, first, &found); return found; } if (map && name == "set") { type->store(body, first, any_arg(args, count, 1)); return self; } if (!map && name == "add") { type->store(body, first, first); return self; }
    if (name == "has") return Any(type->find(body, first, nullptr));
    if (name == "delete") return Any(type->erase(body, first));
    if (name == "clear") { type->clear(body); return Any(); }
    if (name == "forEach") { std::size_t at = 0; Any key, value; type->pin(body, true); while (type->step(body, at, key, value)) any_invoke(first, {value, key, self});
    type->pin(body, false); return Any(); }
    if (name == "keys" || name == "values" || name == "entries") { std::vector<Any> out; std::size_t at = 0; Any key, value; while (type->step(body, at, key, value)) out.push_back(name == "keys" ? key : name == "values" ? value : any_list({key, value}));
    return any_list(std::move(out)); }
    return Any();
}
std::string any_fixed(double value, const std::string& name, const Any& digits);
Any any_promise_method(const Any& self, const std::string& name, const Any* args, std::size_t count);
inline Any (*any_promise_hook)(const Any&, const std::string&, const Any*, std::size_t) = nullptr;
// El error que se está capturando, como any (p.catch(f)).
inline Any (*any_caught)(std::exception_ptr) = nullptr;
[[noreturn]] inline void any_not_function(const char* text, const std::string& name) { any_error((text && *text ? std::string(text) : name) + " is not a function"); }
inline Any any_method(const Any& self, const std::string& name, const Any* args, std::size_t count, const char* text) {
    if (self.nullish()) any_missing(self, name);
    const Any* view = seen_as(self); const Any& it = real(self);
    if (it.tag() == Tag::Object) {
        if (it.type->members) { const AnyClass& own = it.type->members(); if (const AnyMethod* method = own.method(name)) { if (!method->call) any_error("el método '" + name + "' de " + own.name + " no se puede llamar así: usa su nombre (x." + name + "())");
        const Any alive(it); return method->call(alive, args, count); } }
        else if (view && view->type->members) { if (const AnyMethod* method = view->type->members().method(name)) { const Any alive(*view); return method->call(alive, args, count); } }
        const Any found = any_get(self, name); if (found.tag() == Tag::Function && !(found.type == &bound_type && !static_cast<AnyBound*>(found.body())->method)) return any_invoke(found, args, count, text);
        if (name == "hasOwnProperty" || name == "propertyIsEnumerable") return Any(any_owns(self, any_key(any_arg(args, count, 0))));
        if (name == "toString" || name == "toLocaleString") return Any(any_text(self));
        if (name == "valueOf") return self;
        any_not_function(text, name);
    }
    bool known = false; const auto& own = it.tag() == Tag::String ? text_methods : it.tag() == Tag::Array ? list_methods : it.tag() == Tag::Map ? map_methods : it.tag() == Tag::Set ? set_methods : it.tag() == Tag::Number ? number_methods : function_methods; for (const auto one : own) if (one == name) known = true;
    if (known) switch (it.tag()) {
        case Tag::String: { if (name == "match") any_error("match sobre un any: convierte antes el valor a string");
        return any_text_method(it, name, args, count); } case Tag::Array: return any_list_method(it, name, args, count); case Tag::Map: case Tag::Set: { const Any alive(it); return any_table_method(alive, name, args, count); }
        case Tag::Number: return Any(any_fixed(it.number, name, any_arg(args, count, 0)));
        case Tag::Function: { if (name == "call") return any_invoke(it, count > 0 ? args + 1 : args, count > 0 ? count - 1 : 0);
        if (name == "apply") { const std::vector<Any> given = count > 1 && !args[1].nullish() ? any_items(args[1]) : std::vector<Any>(); return any_invoke(it, given.data(), given.size()); }
            std::vector<Any> given(count > 0 ? args + 1 : args, args + count); return any_from<Fn<Any(RestOf<Any>)>>(Fn<Any(RestOf<Any>)>([it, given](RestOf<Any> rest) { std::vector<Any> all = given; for (Any& item : any_items(rest)) all.push_back(std::move(item));
            return any_invoke(it, all.data(), all.size()); })); }
        default: break;
    }
    if (it.tag() == Tag::Promise && any_promise_hook && (name == "then" || name == "catch" || name == "finally")) return any_promise_hook(it, name, args, count);
    if (it.tag() == Tag::Iterator && name == "next") { const Any out = any_dict(); Any key, value; std::size_t at = 0; const bool more = it.type->step(it.body(), at, key, value); as_dict(out).entries.set("value", more ? value : Any()); as_dict(out).entries.set("done", Any(!more)); return out; }
    if (name == "toString") { if (it.tag() == Tag::Number && count > 0 && any_number(args[0]) != 10) return Any(any_fixed(it.number, name, args[0]));
    return Any(any_text(it)); } if (name == "toLocaleString" && it.tag() != Tag::Number) return Any(any_text(it));
    if (name == "valueOf") return it;
    if (name == "hasOwnProperty") return Any(any_owns(it, any_key(any_arg(args, count, 0))));
    any_not_function(text, name);
}
template<class... T> Any any_send(AnySite& site, const Any& self, const T&... args) { const std::array<Any, sizeof...(T) + 1> given{Any(args)...}; return any_method(self, site.name, given.data(), sizeof...(T), site.text); }
inline Any any_send_all(AnySite& site, const Any& self, const Any& args) { const std::vector<Any> given = any_items(args); return any_method(self, site.name, given.data(), given.size(), site.text); }

// ---- console.log ----
template<class Show> std::string any_open(const Any& value, Show&& show) { return inspect_shared(value.head, std::forward<Show>(show)); }
inline std::string any_inspect(InspectContext& ctx, const Any& input, int depth) {
    const Any* view = seen_as(input); const Any& value = real(input);
    switch (value.tag()) { case Tag::Undefined: return "undefined"; case Tag::Null: return "null"; case Tag::Boolean: return value.flag ? "true" : "false"; case Tag::Number: return js_number(value.number); case Tag::BigInt: return value.big().toString() + "n"; case Tag::String: return inspect_string(value.text()); case Tag::Symbol: return symbol_toString(*static_cast<const ets::Symbol*>(value.body())); default: break; }
    if (value.type == &dict_type) return any_open(value, [&]() -> std::string {
        const std::vector<std::string> keys = any_keys(value); if (keys.empty()) return "{}";
        if (depth > 2) return "[Object]";
        ctx.currentDepth = depth; std::vector<std::string> output;
        for (const std::string& key : keys) { const Any item = any_get(value, key); output.push_back(inspect_key(ctx, key) + ": " + (item.tag() == Tag::Function ? "[Function: " + key + "]" : inspect_entry(ctx, item, depth + 1))); }
        return inspect_join(ctx, output, "", "{", "}", false, false, false, depth); });
    (void)view;
    if (value.type == &list_type) return any_open(value, [&]() -> std::string {
        const auto& items = as_list(value).items; if (items.empty()) return "[]";
        if (depth > 2) return "[Array]";
        ctx.currentDepth = depth; std::vector<std::string> output; bool numbers = true, more = false; const std::size_t shown = std::min<std::size_t>(items.size(), 100);
        for (std::size_t at = 0; at < shown; ++at) { if (items[at].tag() != Tag::Number && items[at].tag() != Tag::BigInt) numbers = false;
        output.push_back(inspect_entry(ctx, items[at], depth + 1)); }
        if (items.size() > shown) { output.push_back("... " + std::to_string(items.size() - shown) + " more item" + (items.size() - shown > 1 ? "s" : "")); more = true; }
        return inspect_join(ctx, output, "", "[", "]", true, numbers, more, depth); });
    if (value.type->show) return value.type->show(ctx, value.head, depth);
    return value.tag() == Tag::Promise ? "Promise { <pending> }" : "[Object]";
}
// console.log(...lista): cada elemento como si se hubiera escrito suelto.
inline std::string any_shown(const Any& value);
inline std::string any_line(const Any& list) { std::string out; bool first = true; for (const Any& item : any_items(list)) { if (!first) out += ' ';
first = false; out += any_shown(item); } return out; }
// Lo que escribe console.log: un texto, tal cual; lo demás, como en Node.
inline std::string any_shown(const Any& value) { if (value.tag() == Tag::String) return value.text();
InspectContext ctx; return any_inspect(ctx, value, 0); }
template<class T> std::string any_table_show(InspectContext& ctx, Head* head, int depth) { head->strong.up(); return inspect_custom<Rc<T>>::show(ctx, Rc<T>::adopt(head), depth); }
}  // namespace ets::ir
template<> struct std::hash<ets::ir::Any> { std::size_t operator()(const ets::ir::Any& value) const noexcept { using ets::ir::Tag; switch (value.tag()) { case Tag::Undefined: return 1; case Tag::Null: return 2; case Tag::Boolean: return value.flag ? 3 : 4; case Tag::Number: return value.number != value.number ? 5 : std::hash<double>{}(value.number == 0 ? 0 : value.number); case Tag::String: return std::hash<std::string>{}(value.text()); case Tag::BigInt: return std::hash<std::string>{}(value.big().toString()); case Tag::Symbol: return static_cast<const ets::Symbol*>(value.body())->id; default: return std::hash<const void*>{}(ets::ir::any_identity(value)); } } };
namespace ets {
template<> struct inspect_custom<ir::Any> : std::true_type { static std::string show(InspectContext& ctx, const ir::Any& value, int depth) { return ir::any_inspect(ctx, value, depth); } };
}
namespace ets::ir {
inline const AnyType list_type = [] { AnyType out{Tag::Array, &plain_id<List>};
    out.size = [](void* body) { return static_cast<List*>(body)->items.size(); }; out.at = [](void* body, std::size_t at) { const auto& items = static_cast<List*>(body)->items; return at < items.size() ? items[at] : Any(); };
    out.put = [](void* body, std::size_t at, const Any& value) { auto& items = static_cast<List*>(body)->items; if (at >= items.size()) { if (at > 50000000) any_error("índice demasiado grande para un array: " + std::to_string(at));
    items.resize(at + 1); } items[at] = value; };
    out.splice = [](void* body, std::size_t from, std::size_t remove, const Any* added, std::size_t count) { auto& items = static_cast<List*>(body)->items; if (count == 1 && remove == 0 && from == items.size()) { items.push_back(added[0]); return; } const std::vector<Any> fresh(added, added + count); items.erase(items.begin() + from, items.begin() + from + remove); items.insert(items.begin() + from, fresh.begin(), fresh.end()); };
    return out; }();
inline const AnyType dict_type{Tag::Object, &plain_id<Dict>};
inline const AnyType table_type = [] { AnyType out = *any_body_type<Table>(); out.show = &any_table_show<Table>; return out; }();
inline const AnyType unique_type = [] { AnyType out = *any_body_type<Unique>(); out.show = &any_table_show<Unique>; return out; }();
inline const AnyType bound_type = [] { AnyType out{Tag::Function, &plain_id<AnyBound>}; out.show = [](InspectContext&, Head* head, int) { return "[Function: " + static_cast<Block<AnyBound>*>(head)->value.name + "]"; }; return out; }();
inline const AnyType cursor_type{Tag::Iterator, &plain_id<AnyCursor>};
inline std::string any_fixed(double value, const std::string& name, const Any& digits) {
    if (name == "toFixed") return ets_numeric::fixed(value, digits.tag() == Tag::Undefined ? 0 : any_number(digits));
    if (name == "toString") return ets_numeric::radixString(value, any_number(digits));
    if (digits.tag() == Tag::Undefined && name == "toPrecision") return any_text(Any(value));
    return name == "toPrecision" ? ets_numeric::precision(value, any_number(digits)) : ets_numeric::exponential(value, any_number(digits), digits.tag() != Tag::Undefined);
}

// ---- JSON ----
inline void quote_json(std::string& out, const std::string& text);
template<class Layout> bool any_write(std::string& out, const Any& input, Layout& layout, std::vector<const void*>& path) {
    const Any& value = real(input);
    switch (value.tag()) { case Tag::Undefined: case Tag::Function: case Tag::Symbol: return false; case Tag::Null: out += "null"; return true; case Tag::Boolean: out += value.flag ? "true" : "false"; return true; case Tag::Number: out += !std::isfinite(value.number) ? "null" : number_text(value.number); return true; case Tag::String: quote_json(out, value.text()); return true; case Tag::BigInt: any_error("Do not know how to serialize a BigInt"); case Tag::Map: case Tag::Set: case Tag::Promise: case Tag::Iterator: case Tag::Other: out += "{}"; return true; default: break; }
    const void* self = any_identity(value); for (const void* seen : path) if (seen == self) any_error("Converting circular structure to JSON");
    path.push_back(self); const std::string saved = layout.current; bool first = true; layout.current += layout.gap;
    const auto item = [&] { if (!first) out += ',';
    first = false; if (!layout.gap.empty()) { out += '\n'; out += layout.current; } }; const auto close = [&](char bracket) { layout.current = saved; if (!first && !layout.gap.empty()) { out += '\n'; out += saved; } out += bracket; path.pop_back(); };
    if (value.tag() == Tag::Array) { out += '['; for (std::size_t at = 0; at < value.type->size(value.body()); ++at) { item(); if (!any_write(out, value.type->at(value.body(), at), layout, path)) out += "null"; } close(']'); return true; }
    if (const Any made = any_get(value, "toJSON"); made.tag() == Tag::Function) { layout.current = saved; path.pop_back(); return any_write(out, any_invoke(made, nullptr, 0), layout, path); }
    out += '{'; for (const std::string& key : any_keys(input)) { std::string piece; if (!any_write(piece, any_get(input, key), layout, path)) continue;
    item(); quote_json(out, key); out += layout.gap.empty() ? ":" : ": "; out += piece; } close('}'); return true;
}
template<class Layout> bool any_write(std::string& out, const Any& value, Layout& layout) { std::vector<const void*> path; return any_write(out, value, layout, path); }
inline void quote_json(std::string& out, const std::string& text) {
    out += '"'; for (const unsigned char c : text) switch (c) { case '"': out += "\\\""; break; case '\\': out += "\\\\"; break; case '\b': out += "\\b"; break; case '\f': out += "\\f"; break; case '\n': out += "\\n"; break; case '\r': out += "\\r"; break; case '\t': out += "\\t"; break; default: if (c < 0x20) { out += "\\u00"; out += "0123456789abcdef"[c >> 4]; out += "0123456789abcdef"[c & 15]; } else out += static_cast<char>(c); } out += '"';
}
// JSON.parse sin tipo: directamente a any, con las claves en su orden. false si no es JSON.
struct AnyReader {
    const std::string& text; std::size_t at = 0; int depth = 0;
    void space() { while (at < text.size() && (text[at] == ' ' || text[at] == '\t' || text[at] == '\n' || text[at] == '\r')) ++at; }
    bool word(const char* wanted) { const std::size_t size = std::strlen(wanted); if (text.compare(at, size, wanted) != 0) return false;
    at += size; return true; }
    bool hex(unsigned& code) { if (at + 4 > text.size()) return false;
    code = 0; for (int k = 0; k < 4; ++k) { const char c = text[at++]; code = code * 16 + (c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : 1000000); } return code < 65536; }
    bool string(std::string& out) {
        if (at >= text.size() || text[at] != '"') return false;
        ++at;
        while (at < text.size()) { const unsigned char c = text[at++]; if (c == '"') return true;
        if (c < 0x20) return false;
        if (c != '\\') { out += static_cast<char>(c); continue; } if (at >= text.size()) return false;
            switch (text[at++]) { case '"': out += '"'; break; case '\\': out += '\\'; break; case '/': out += '/'; break; case 'b': out += '\b'; break; case 'f': out += '\f'; break; case 'n': out += '\n'; break; case 'r': out += '\r'; break; case 't': out += '\t'; break;
                case 'u': { unsigned code = 0; if (!hex(code)) return false;
                if (code >= 0xD800 && code < 0xDC00 && text.compare(at, 2, "\\u") == 0) { at += 2; unsigned low = 0; if (!hex(low)) return false;
                if (low >= 0xDC00 && low < 0xE000) code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00); else at -= 6; }
                    if (code < 0x80) out += static_cast<char>(code); else if (code < 0x800) { out += static_cast<char>(0xC0 | code >> 6); out += static_cast<char>(0x80 | (code & 63)); } else if (code < 0x10000) { out += static_cast<char>(0xE0 | code >> 12); out += static_cast<char>(0x80 | (code >> 6 & 63)); out += static_cast<char>(0x80 | (code & 63)); } else { out += static_cast<char>(0xF0 | code >> 18); out += static_cast<char>(0x80 | (code >> 12 & 63)); out += static_cast<char>(0x80 | (code >> 6 & 63)); out += static_cast<char>(0x80 | (code & 63)); } break; }
                default: return false; } }
        return false;
    }
    bool digits() { const std::size_t from = at; while (at < text.size() && text[at] >= '0' && text[at] <= '9') ++at;
    return at > from; }
    bool value(Any& out) {
        space(); if (at >= text.size() || depth > 5000) return false;
        const char c = text[at];
        if (c == '{') { ++at; ++depth; out = any_dict(); space(); if (at < text.size() && text[at] == '}') { ++at; --depth; return true; } while (true) { space(); std::string key; Any item; if (!string(key)) return false;
        space(); if (at >= text.size() || text[at++] != ':' || !value(item)) return false;
        as_dict(out).entries.set(key, std::move(item)); space(); if (at >= text.size()) return false;
        const char next = text[at++]; if (next == '}') { --depth; return true; } if (next != ',') return false; } }
        if (c == '[') { ++at; ++depth; std::vector<Any> items; space(); if (at < text.size() && text[at] == ']') { ++at; --depth; out = any_list({}); return true; } while (true) { Any item; if (!value(item)) return false;
        items.push_back(std::move(item)); space(); if (at >= text.size()) return false;
        const char next = text[at++]; if (next == ']') { --depth; out = any_list(std::move(items)); return true; } if (next != ',') return false; } }
        if (c == '"') { std::string made; if (!string(made)) return false;
        out = Any(std::move(made)); return true; } if (c == 't') { out = Any(true); return word("true"); } if (c == 'f') { out = Any(false); return word("false"); } if (c == 'n') { out = Any::null(); return word("null"); }
        const std::size_t from = at; if (c == '-') ++at;
        if (at < text.size() && text[at] == '0') ++at; else if (!digits()) return false;
        if (at < text.size() && text[at] == '.') { ++at; if (!digits()) return false; } if (at < text.size() && (text[at] == 'e' || text[at] == 'E')) { ++at; if (at < text.size() && (text[at] == '+' || text[at] == '-')) ++at;
        if (!digits()) return false; }
        out = Any(std::strtod(text.substr(from, at - from).c_str(), nullptr)); return true;
    }
};
inline bool any_parse(const std::string& text, Any& out);
// Un T leído de un JSON con algún any dentro: otra vez, con los any y las claves en su orden.
template<class D> void any_reread(const std::string& text, D& out) requires std::is_same_v<plain_t<D>, D> { Any whole; Miss miss; D again{}; if (any_parse(text, whole) && any_into<D>(whole, again, miss)) out = std::move(again); }
inline bool any_parse(const std::string& text, Any& out) { AnyReader reader{text}; if (!reader.value(out)) return false;
reader.space(); return reader.at == text.size(); }
// La misma vista que usan node:events, node:assert y node:util (runtime/lib/node/value.hpp).
template<class Value> Value any_node_value(const Any& input) {
    Value out; const Any* view = seen_as(input); const Any value = view && view->type->members ? *view : real(input); out.held = input; out.dynamic = [input] { return std::any(input); };
    if (value.heap()) out.identity = any_identity(value);
    switch (value.tag()) {
        case Tag::Undefined: return out; case Tag::Null: out.kind = Value::Null; return out; case Tag::Boolean: out.kind = Value::Boolean; out.boolean = value.flag; return out; case Tag::Number: out.kind = Value::Number; out.number = value.number; return out; case Tag::String: out.kind = Value::String; out.text = value.text(); return out;
        case Tag::Object: out.kind = Value::Object; if (value.type->members) out.name = value.type->members().name;
        out.fields = [input] { std::vector<std::pair<std::string, Value>> all; for (const std::string& key : any_keys(input)) all.emplace_back(key, any_node_value<Value>(any_get(input, key)));
        return all; }; return out;
        case Tag::Array: case Tag::Set: out.kind = value.tag() == Tag::Array ? Value::Array : Value::Set; out.items = [value] { std::vector<Value> all; for (const Any& item : any_items(value)) all.push_back(any_node_value<Value>(item));
        return all; }; return out;
        case Tag::Map: out.kind = Value::Map; out.items = [value] { std::vector<Value> all; std::size_t at = 0; Any key, item; while (value.type->step(value.body(), at, key, item)) { all.push_back(any_node_value<Value>(key)); all.push_back(any_node_value<Value>(item)); } return all; }; return out;
        default: out.kind = Value::Other; return out;
    }
}
}  // namespace ets::ir
