// node/assert.ts: comparar por su forma dos valores de cualquier tipo.
#pragma once
#include "runtime/lib/node/value.hpp"

namespace ets_node {

template <typename T> bool assertTruthy(const T& value) {
    const Value seen = value_of(value);
    switch (seen.kind) { case Value::Undefined: case Value::Null: return false; case Value::Boolean: return seen.boolean; case Value::Number: return seen.number != 0 && !std::isnan(seen.number); case Value::String: return !seen.text.empty(); default: return true; }
}
// "" si son iguales; si no, qué ha pasado. Dos objetos solo son el mismo si comparten su rc.
template <typename T> const void* shared_address(const T& value) { if constexpr (ets::InspectShared<T>) return static_cast<const void*>(value.get()); else return nullptr; }
template <typename A, typename B> bool assertSame(const A& a, const B& b) {
    const Value left = value_of(a), right = value_of(b);
    if (left.kind <= Value::String || right.kind <= Value::String) return same_primitive(left, right);
    const void* one = shared_address(a); return one != nullptr && one == shared_address(b);
}
template <typename A> bool assertObject(const A& value) { return value_of(value).kind > Value::String; }
template <typename A, typename B> bool assertDeep(const A& a, const B& b, bool strict) { return same_deep(value_of(a), value_of(b), strict); }
template <typename T> std::string assertText(const T& value) { return inspect_text(value); }
template <typename E> std::vector<std::string> assertExpected(const E& expected) {
    const Value seen = value_of(expected); if (seen.kind != Value::Object) return {}; std::vector<std::string> out{"f"}; std::string source, flags; bool pattern = false;
    for (const auto& field : seen.fields()) { if (field.first == "source") source = field.second.text; else if (field.first == "flags") flags = field.second.text; else if (field.first == "lastIndex") pattern = true; else if (field.second.kind == Value::String) { out.push_back(field.first); out.push_back(field.second.text); } else if (field.second.kind != Value::Undefined) { out.push_back(field.first); out.push_back(""); } }
    if (pattern) return {"re", source, flags};
    return out;
}

}  // namespace ets_node
