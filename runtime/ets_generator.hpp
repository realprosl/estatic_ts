#pragma once

// Generadores (#240): `function*` es una corutina C++20 que hace co_yield.
// ets::Generator<T> es copiable y las copias comparten el mismo estado (como un
// objeto generador de JavaScript); el frame se libera con la última copia.
// for…of llama a advance() (reanuda hasta el siguiente yield) y lee value().
// Con Generator<T, N>, g.next(v) reanuda pasando v: el yield en curso vale
// Optional<N> (vacío si se reanudó sin valor, como el primer next() o for…of).

#include <coroutine>
#include <exception>
#include <memory>
#include <optional>
#include <type_traits>
#include <utility>
#include <vector>

#include "ets_optional.hpp"
#include "ets_string.hpp"

namespace ets {

// g.next(): done y value (T | undefined), como el IteratorResult de JavaScript.
template <typename T>
struct IteratorResult {
    bool done = true;
    Optional<T> value;
    bool operator==(const IteratorResult& other) const { return done == other.done && value == other.value; }
};

namespace generator_detail {
template <typename N> struct Sent { Optional<N> sent; };
template <> struct Sent<void> {};
}  // namespace generator_detail

template <typename T, typename N = void>
class Generator {
public:
    struct promise_type : generator_detail::Sent<N> {
        std::optional<T> current;
        Generator get_return_object() { return Generator(std::coroutine_handle<promise_type>::from_promise(*this)); }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        struct YieldAwaiter {
            promise_type* promise;
            bool await_ready() const noexcept { return false; }
            void await_suspend(std::coroutine_handle<>) const noexcept {}
            auto await_resume() const {
                if constexpr (std::is_void_v<N>) return;
                else { Optional<N> value = std::move(promise->sent); promise->sent = Optional<N>::none(); return value; }
            }
        };
        template <typename U>
        YieldAwaiter yield_value(U&& value) {
            current.emplace(std::forward<U>(value));
            return YieldAwaiter{this};
        }
        void return_void() noexcept {}
#if defined(ETS_EXCEPTIONS)
        // Lo que lanza el cuerpo llega a quien pide el valor.
        std::exception_ptr failure;
        void unhandled_exception() noexcept { failure = std::current_exception(); }
        void rethrow() { if (failure) std::rethrow_exception(std::exchange(failure, {})); }
#else
        void unhandled_exception() { std::terminate(); }
#endif
    };
    using Handle = std::coroutine_handle<promise_type>;

    Generator() = default;
    explicit Generator(Handle handle) : state(std::make_shared<State>(handle)) {}

    // Reanuda hasta el siguiente yield; false si el generador ya terminó.
    bool advance() {
        if (!state || !state->handle || state->handle.done()) return false;
        state->handle.promise().current.reset();
        state->handle.resume();
#if defined(ETS_EXCEPTIONS)
        state->handle.promise().rethrow();
#endif
        return !state->handle.done();
    }
    T& value() { return *state->handle.promise().current; }
    // g.next() / g.next(v).
    IteratorResult<T> step() {
        IteratorResult<T> result;
        if (advance()) { result.done = false; result.value = Optional<T>::some(value()); }
        return result;
    }
    template <typename V>
    IteratorResult<T> step(V&& sent) {
        if (state && state->handle && !state->handle.done()) state->handle.promise().sent = Optional<N>::some(std::forward<V>(sent));
        return step();
    }
    // Salir de un for…of con break: no da más valores.
    void close() { if (state && state->handle) { state->handle.destroy(); state->handle = {}; } }
    bool operator==(const Generator& other) const { return state == other.state; }

private:
    struct State {
        Handle handle;
        explicit State(Handle owned) : handle(owned) {}
        State(const State&) = delete;
        State& operator=(const State&) = delete;
        ~State() { if (handle) handle.destroy(); }
    };
    std::shared_ptr<State> state;
};

template <typename G>
void generator_close(const G& generator) { const_cast<G&>(generator).close(); }

// m.keys() usado como iterador (it.next()): recorre los valores que había al pedirlo.
template <typename T>
Generator<T> cursor_of(std::vector<T> values) { for (auto& value : values) co_yield std::move(value); }
// m.keys().next(): solo hace falta el primero.
template <typename T, typename C, typename F>
Generator<T> first_of(const C& table, F read) {
    std::vector<T> values; if (const auto* entry = table.firstEntry()) values.push_back(read(*entry));
    return cursor_of<T>(std::move(values));
}

template <typename T, typename N>
IteratorResult<T> generator_next(const Generator<T, N>& generator) { return const_cast<Generator<T, N>&>(generator).step(); }
template <typename T, typename N, typename V>
IteratorResult<T> generator_next(const Generator<T, N>& generator, V&& sent) { return const_cast<Generator<T, N>&>(generator).step(std::forward<V>(sent)); }

// Una lista, un Set, un Map o un string donde se pide un Iterable<T>.
namespace ir {
template <typename T, typename C>
Generator<T> iterate(C source) {
    if constexpr (std::is_same_v<C, std::string>) { for (std::size_t at = 0; at < source.size();) co_yield string_next(source, at); }
    else if constexpr (requires { source.data().begin()->second; }) { for (const auto& pair : source.data()) co_yield T(pair.first, pair.second); }
    else if constexpr (requires { source.data().begin(); }) { for (const auto& item : source.data()) co_yield T(item); }
    else for (const auto& item : source) co_yield T(item);
}
}  // namespace ir
}  // namespace ets
