// structuredClone: copia un valor entero, también los objetos compartidos que tiene dentro y sus ciclos.
#pragma once
#include <tuple>
#include <unordered_map>
#include <utility>
#include <variant>
#include <vector>
#include "runtime/ets_ref.hpp"

namespace ets_node {

using Cloned = std::unordered_map<const void*, ets::ir::Ref>;
template<class T> void clone_in(T& value, Cloned& seen);
template<class T> struct cloned_variant : std::false_type {};
template<class... A> struct cloned_variant<std::variant<A...>> : std::true_type {};
template<class T> struct cloned_tuple : std::false_type {};
template<class... A> struct cloned_tuple<std::tuple<A...>> : std::true_type {};

// Un handle nuevo por cada objeto; el mismo objeto dos veces sigue siendo uno solo.
inline void clone_ref(ets::ir::Ref& value, Cloned& seen) {
    if (!value) return;
    const ets::ir::Ref old = value;
    if (const auto found = seen.find(old.get()); found != seen.end()) { value = found->second; return; }
    ets::ir::visit_object(old, [&](const auto& object) { using O = std::remove_cvref_t<decltype(object)>; value = ets::ir::Ref::make(O(object)); });
    seen.emplace(old.get(), value);
    ets::ir::visit_object(value, [&](const auto& object) { const_cast<std::remove_cvref_t<decltype(object)>&>(object).ets_fields([&](const char*, auto& field) { clone_in(field.get(), seen); }); });
}
template<class T> void clone_in(T& value, Cloned& seen) {
    if constexpr (std::is_arithmetic_v<T> || std::is_same_v<T, std::string>) return;
    else if constexpr (std::is_base_of_v<ets::ir::Ref, T>) clone_ref(value, seen);
    else if constexpr (requires { typename T::element_type; T::make(*value); }) { if (value) { value = T::make(typename T::element_type(*value)); clone_in(*value, seen); } }
    else if constexpr (requires { value.isPresent(); value.value(); }) { if (value.isPresent()) clone_in(value.value(), seen); }
    else if constexpr (requires { value.keys(); value.values(); value.entries(); value.clear(); }) { T out = value; out.clear(); for (auto entry : value.entries()) { auto item = std::get<1>(entry); clone_in(item, seen); out.set(std::get<0>(entry), item); } value = std::move(out); }
    else if constexpr (cloned_variant<T>::value) std::visit([&](auto& item) { clone_in(item, seen); }, value);
    else if constexpr (cloned_tuple<T>::value) std::apply([&](auto&... item) { (clone_in(item, seen), ...); }, value);
    else if constexpr (requires { value.data; std::visit([](auto&) {}, value.data); }) clone_in(value.data, seen);
    else if constexpr (requires { value.begin(); value.end(); value.push_back(*value.begin()); }) { if constexpr (!std::is_arithmetic_v<typename T::value_type>) for (auto& item : value) clone_in(item, seen); }
    else if constexpr (requires { value.ets_fields([](const char*, auto&) {}); }) value.ets_fields([&](const char*, auto& field) { clone_in(field.get(), seen); });
}
template<class T> T structured_clone(T value) { Cloned seen; clone_in(value, seen); return value; }

}  // namespace ets_node
