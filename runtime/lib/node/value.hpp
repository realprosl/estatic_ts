// Un valor cualquiera del programa, con su forma: lo usan node:events (los argumentos de emit
// llegan a oyentes que solo se conocen al ejecutar) y node:assert (comparar en profundidad).
#pragma once
#include <optional>
#include <any>
#include <cmath>
#include <functional>
#include <memory>
#include <string>
#include <string_view>
#include <utility>
#include <variant>
#include <vector>
#include "runtime/ets_ir.hpp"
#include "runtime/ets_string.hpp"
#ifdef ETS_DYNAMIC
#include "runtime/ets_any.hpp"
#endif

namespace ets::ir { template<class T> struct ObjectClass; }  // ets_ref.hpp, solo con --ref-objects

namespace ets_node {

struct Value {
    enum Kind { Undefined, Null, Boolean, Number, String, Object, Array, Map, Set, Other };
    Kind kind = Undefined; std::any held; std::string name;  // la clase, si es un objeto de una
    const void* identity = nullptr;
    bool boolean = false; double number = 0; std::string text;
    // Lo de dentro, solo si hace falta: los campos con su nombre, los elementos, o clave y valor seguidos.
    std::function<std::any()> dynamic;  // el mismo valor como un any (docs/any.md), si el programa los usa
    std::function<std::vector<std::pair<std::string, Value>>()> fields; std::function<std::vector<Value>()> items;
};

template <typename T> struct value_boxes : std::false_type {};
template <typename... A> struct value_boxes<std::variant<A...>> : std::bool_constant<ets::inspect_boxes<std::variant<A...>>::value> {};
template <typename T> concept ValueSum = !ets::InspectRecord<T> && requires(const T& value) { std::visit([](const auto&) {}, value.data); };

template <typename T> Value value_parts(const T& input);
template <typename T> Value value_of(const T& input) {
    Value out = value_parts(input);
#ifdef ETS_DYNAMIC
    if constexpr (!std::is_same_v<T, std::nullptr_t> && std::is_copy_constructible_v<T>) if (!out.dynamic) out.dynamic = [input] { return std::any(ets::ir::any_from<T>(input)); };
#endif
    return out;
}
template <typename T> Value value_parts(const T& input) {
    Value out;
    if constexpr (std::is_same_v<T, std::nullptr_t>) return out;
    else if constexpr (requires { requires T::dynamic_value; }) return any_node_value<Value>(input);
    else if constexpr (ets::inspect_optional<T>::value) { if (input.isPresent()) return value_of(input.value()); if (input.isNull()) out.kind = Value::Null; return out; }
    else if constexpr (ets::InspectInterface<T>) return std::visit([](const auto& box) -> Value { if constexpr (std::is_same_v<std::remove_cvref_t<decltype(box)>, std::monostate>) return Value{}; else { Value v = value_of(box.get()); if constexpr (requires { box.ref(); }) v.identity = box.ref().get(); return v; } }, input.data);
    else if constexpr (ValueSum<T>) return std::visit([](const auto& part) { return value_of(part); }, input.data);
    else {
        // --ref-objects: el objeto mismo, con la forma de lo que hay dentro. visit_object lo da el código generado.
        if constexpr (requires { T::shared_object; }) {
            if (!input) return out;
            visit_object(input, [&](const auto& object) { using O = std::remove_cvref_t<decltype(object)>; out = value_of(object); out.name = ets::ir::ObjectClass<O>::name; }); out.held = input; out.identity = input.get(); return out;
        } else if constexpr (requires { T::shared_body; }) { if (!input) return out; out = value_of(*input); out.held = input; out.identity = input.get(); return out; }
        if constexpr (std::is_copy_constructible_v<T>) out.held = input;
        if constexpr (std::is_same_v<T, bool>) { out.kind = Value::Boolean; out.boolean = input; }
        else if constexpr (std::is_arithmetic_v<T>) { out.kind = Value::Number; out.number = static_cast<double>(input); }
        else if constexpr (std::is_same_v<T, std::string>) { out.kind = Value::String; out.text = input; }
        else if constexpr (ets::InspectShared<T>) {
            if (!input) return Value{};
            out = value_of(*input); if constexpr (std::is_copy_constructible_v<T>) out.held = input;
            out.identity = input.get();
        } else if constexpr (ets::InspectRecord<T>) {
            out.kind = Value::Object; if constexpr (requires { T::ets_class; }) out.name = T::ets_class;
            auto kept = std::make_shared<T>(input);
            out.fields = [kept] {
                std::vector<std::pair<std::string, Value>> all;
                std::as_const(*kept).ets_fields([&](const char* key, const auto& field) {
                    Value value = value_of(field.get()); bool optional = false;
                    if constexpr (requires { T::ets_optional; }) optional = std::string_view(T::ets_optional).find("," + std::string(key) + ",") != std::string_view::npos;
                    if (!optional || value.kind != Value::Undefined) all.emplace_back(key, std::move(value));
                });
                return all;
            };
        } else if constexpr (ets::inspect_vector<T>::value) { out.kind = Value::Array; auto kept = std::make_shared<T>(input); out.items = [kept] { std::vector<Value> all; for (const auto& item : *kept) all.push_back(value_of(static_cast<const typename T::value_type&>(item))); return all; }; }
        else if constexpr (ets::inspect_tuple<T>::value) { out.kind = Value::Array; auto kept = std::make_shared<T>(input); out.items = [kept] { std::vector<Value> all; std::apply([&](const auto&... item) { (all.push_back(value_of(item)), ...); }, *kept); return all; }; }
        else if constexpr (ets::inspect_keyed<T>::value) { out.kind = Value::Map; auto kept = std::make_shared<T>(input); out.items = [kept] { std::vector<Value> all; for (const auto& pair : kept->data()) { all.push_back(value_of(pair.first)); all.push_back(value_of(pair.second)); } return all; }; }
        else if constexpr (ets::inspect_set<T>::value) { out.kind = Value::Set; auto kept = std::make_shared<T>(input); out.items = [kept] { std::vector<Value> all; for (const auto& item : kept->data()) all.push_back(value_of(item)); return all; }; }
        else out.kind = Value::Other;
        return out;
    }
}

// Lo contrario: el valor como un P, si tiene su forma. Un objeto sirve para una interfaz si tiene sus campos.
template <typename P> bool value_as(const Value& value, P& out);
template <typename P, typename... A> bool value_alternative(const Value& value, P& out, const std::variant<A...>*) {
    bool done = false;
    ([&] {
        if (done) return;
        if constexpr (std::is_same_v<A, std::monostate>) return;
        else if constexpr (value_boxes<std::variant<A...>>::value) { using T = typename A::value_type; if (const T* exact = std::any_cast<T>(&value.held)) { out = P{std::variant<A...>{std::in_place_type<A>, *exact}}; done = true; } }
        else { A part{}; if (value_as(value, part)) { out = P{std::variant<A...>{std::in_place_type<A>, std::move(part)}}; done = true; } }
    }(), ...);
    return done;
}
template <typename P> bool value_as(const Value& value, P& out) {
    if constexpr (ets::inspect_optional<P>::value) {
        using T = std::remove_cvref_t<decltype(out.value())>;
        if (value.kind == Value::Undefined || value.kind == Value::Null) { out = P::none(); return true; }
        T inner{}; if (!value_as(value, inner)) return false; out = P::some(std::move(inner)); return true;
    } else {
        if constexpr (std::is_copy_constructible_v<P>) if (const P* exact = std::any_cast<P>(&value.held)) { out = *exact; return true; }
        if constexpr (requires { requires P::dynamic_value; }) { if (value.dynamic) { std::any made = value.dynamic(); if (const P* found = std::any_cast<P>(&made)) { out = *found; return true; } } return false; } else
        if constexpr (std::is_same_v<P, bool>) { if (value.kind != Value::Boolean) return false; out = value.boolean; return true; }
        else if constexpr (requires { P::shared_body; }) { typename P::element_type made{}; if (!value_as(value, made)) return false; out = P::make(std::move(made)); return true; }
        else if constexpr (std::is_arithmetic_v<P>) { if (value.kind != Value::Number) return false; out = static_cast<P>(value.number); return true; }
        else if constexpr (requires { out.data; } && !ets::InspectRecord<P>) return value_alternative(value, out, static_cast<const decltype(out.data)*>(nullptr));
        else if constexpr (ets::InspectRecord<P>) {
            if (value.kind != Value::Object) return false;
            const auto fields = value.fields(); bool fits = true; P made{};
            made.ets_fields([&](const char* key, auto& field) {
                using T = std::remove_cvref_t<decltype(field.get())>; T part{}; const Value* found = nullptr; for (const auto& item : fields) if (item.first == key) found = &item.second;
                static const Value missing; if (value_as(found ? *found : missing, part)) field.set(std::move(part)); else fits = false;
            });
            if (fits) out = std::move(made);
            return fits;
        } else if constexpr (ets::inspect_vector<P>::value) {
            if (value.kind != Value::Array) return false;
            P made; for (const Value& item : value.items()) { typename P::value_type part{}; if (!value_as(item, part)) return false; made.push_back(std::move(part)); }
            out = std::move(made); return true;
        } else return false;
    }
}

inline bool same_primitive(const Value& a, const Value& b) {
    if (a.kind != b.kind) return false;
    switch (a.kind) {
        case Value::Undefined: case Value::Null: return true;
        case Value::Boolean: return a.boolean == b.boolean;
        case Value::Number: return std::isnan(a.number) ? std::isnan(b.number) : a.number == b.number && std::signbit(a.number) == std::signbit(b.number);
        case Value::String: return a.text == b.text;
        default: return false;
    }
}
// Los bytes de un Buffer (node/buffer.ts), que es una vista: se compara lo que se ve, no la memoria que hay detrás.
inline std::optional<std::string> buffer_bytes(const Value& value) {
    std::optional<std::string> bytes; double from = -1, count = -1;
    for (const auto& [name, field] : value.fields()) {
        if (name == "__state") { for (const auto& [inner, text] : field.fields ? field.fields() : std::vector<std::pair<std::string, Value>>{}) if (inner == "bytes") bytes = text.text; }
        else if (name == "__offset") from = field.number; else if (name == "length") count = field.number;
    }
    if (!bytes || from < 0 || count < 0) return std::nullopt;
    return bytes->substr(static_cast<std::size_t>(from), static_cast<std::size_t>(count));
}
inline bool same_deep_walk(const Value& a, const Value& b, bool strict, std::vector<std::pair<const void*, const void*>>& seen) {
    if (a.kind <= Value::String || b.kind <= Value::String) {
        if (!strict && a.kind != b.kind) {
            if (a.kind <= Value::Null && b.kind <= Value::Null) return true;
            const auto number = [](const Value& v) { return v.kind == Value::Number ? v.number : v.kind == Value::Boolean ? (v.boolean ? 1.0 : 0.0) : v.kind == Value::String && !v.text.empty() ? std::strtod(v.text.c_str(), nullptr) : v.kind == Value::String ? 0.0 : std::nan(""); };
            return number(a) == number(b);
        }
        return same_primitive(a, b) || (!strict && a.kind == Value::Number && b.kind == Value::Number && a.number == b.number);
    }
    if (a.kind != b.kind || (strict && a.name != b.name)) return false;
    if (a.identity && b.identity) {
        if (a.identity == b.identity) return true;
        for (const auto& [leftId, rightId] : seen) {
            if (leftId == a.identity && rightId == b.identity) return true;
        }
        seen.emplace_back(a.identity, b.identity);
    }
    struct SeenGuard {
        std::vector<std::pair<const void*, const void*>>& items;
        bool active;
        ~SeenGuard() { if (active) items.pop_back(); }
    } guard{seen, a.identity && b.identity};
    if (a.kind == Value::Object) {
        if (a.name == "Buffer" && b.name == "Buffer") { const auto one = buffer_bytes(a), other = buffer_bytes(b); if (one && other) return *one == *other; }
        const auto left = a.fields(), right = b.fields(); if (left.size() != right.size()) return false;
        for (const auto& item : left) { const Value* found = nullptr; for (const auto& other : right) if (other.first == item.first) found = &other.second; if (!found || !same_deep_walk(item.second, *found, strict, seen)) return false; }
        return true;
    }
    if (a.kind == Value::Other) return false;
    const auto left = a.items(), right = b.items(); if (left.size() != right.size()) return false; const std::size_t step = a.kind == Value::Map ? 2 : 1;
    if (a.kind == Value::Array) { for (std::size_t at = 0; at < left.size(); ++at) if (!same_deep_walk(left[at], right[at], strict, seen)) return false; return true; }
    std::vector<bool> used(right.size());
    for (std::size_t at = 0; at < left.size(); at += step) {
        bool found = false;
        for (std::size_t to = 0; to < right.size() && !found; to += step) if (!used[to] && same_deep_walk(left[at], right[to], strict, seen) && (step == 1 || same_deep_walk(left[at + 1], right[to + 1], strict, seen))) used[to] = found = true;
        if (!found) return false;
    }
    return true;
}
inline bool same_deep(const Value& a, const Value& b, bool strict) {
    std::vector<std::pair<const void*, const void*>> seen;
    return same_deep_walk(a, b, strict, seen);
}
template <typename T> std::string inspect_text(const T& value) { ets::InspectContext context; return ets::inspect_value(context, value, 0); }

}  // namespace ets_node
