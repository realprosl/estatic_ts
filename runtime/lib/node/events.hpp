// node/events.ts: los oyentes se guardan sin su tipo y emit les pasa los argumentos por su forma.
#pragma once
#include <array>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <type_traits>
#include "runtime/lib/node/value.hpp"

namespace ets_node {

struct EventArg {
    const void* ptr = nullptr;
    const void* tag = nullptr;
    Value (*materialize)(const void*) = nullptr;
};
struct EventCall { const std::string* event = nullptr; const EventArg* arguments = nullptr; std::size_t count = 0; };
inline thread_local const EventCall* eventCall = nullptr;

template <typename T> inline const char event_tag_token = 0;
template <typename T> inline const void* event_tag() { return &event_tag_token<std::remove_cvref_t<T>>; }
template <typename T> inline Value materialize_event_arg(const void* ptr) { return value_of(*static_cast<const std::remove_cvref_t<T>*>(ptr)); }

[[noreturn]] inline void eventMismatch(std::size_t position) {
    std::cout.flush(); const std::size_t total = eventCall->count;
    std::cerr << "El evento '" << *eventCall->event << "' " << (position < total ? "lleva en el argumento " + std::to_string(position + 1) + " un valor que no encaja con el tipo que espera su oyente" : "no lleva el argumento " + std::to_string(position + 1) + " que espera su oyente") << std::endl;
    std::exit(1);
}
template <typename P> P eventArgument(std::size_t position) {
    const EventCall& call = *eventCall;
    if constexpr (std::is_copy_constructible_v<P>) {
        if (position < call.count && call.arguments[position].tag == event_tag<P>()) {
            return *static_cast<const P*>(call.arguments[position].ptr);
        }
    }
    static const Value missing; P out{};
    if (position < call.count) {
        const Value materialized = call.arguments[position].materialize(call.arguments[position].ptr);
        if (!value_as(materialized, out)) eventMismatch(position);
        return out;
    }
    if (!value_as(missing, out)) eventMismatch(position);
    return out;
}
template <typename Call> struct ListenerShape { static_assert(sizeof(Call) == 0, "on y once necesitan una función: e.on(\"evento\", (x: number) => …)"); };
// H es std::function o, con --ref-objects, ets::ir::Fn.
template <template <typename> class H, typename R, typename... P> struct ListenerShape<H<R(P...)>> {
    template <std::size_t... I> static void run(const H<R(P...)>& listener, std::index_sequence<I...>) {
        // Las llaves fijan el orden y los sacan antes de llamar: el oyente puede hacer otro emit.
        std::tuple<std::remove_cvref_t<P>...> given{eventArgument<std::remove_cvref_t<P>>(I)...}; (void)listener(std::move(std::get<I>(given))...);
    }
    static H<void()> wrap(H<R(P...)> listener) { return [listener = std::move(listener)] { run(listener, std::index_sequence_for<P...>{}); }; }
};
template <typename F> auto eventListener(const F& listener) { return ListenerShape<F>::wrap(listener); }

template <typename Runs, typename... A> void emitEvent(const std::string& event, const Runs& listeners, const A&... values) {
    const std::array<EventArg, sizeof...(A)> packed = {
        EventArg{static_cast<const void*>(&values), event_tag<A>(), &materialize_event_arg<A>}...
    };
    const EventCall call{&event, packed.data(), sizeof...(A)};
    struct Restore { const EventCall* outer; ~Restore() { eventCall = outer; } } restore{eventCall};
    for (const auto& listener : listeners) { eventCall = &call; listener(); }
}
// Lo que dice Node si nadie escucha 'error': el mensaje del error, o el valor.
template <typename A> std::string unhandledError(const A& value) {
    const Value seen = value_of(value); if (seen.kind == Value::Object) for (const auto& field : seen.fields()) if (field.first == "message" && field.second.kind == Value::String) return field.second.text;
    return "Unhandled error. (" + inspect_text(value) + ")";
}

}  // namespace ets_node
