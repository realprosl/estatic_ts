#pragma once

// Generadores async (#240): `async function*` es una corutina C++20 que hace
// co_await (de Tasks) y co_yield. ets::AsyncGenerator<T> es copiable y las
// copias comparten el estado, como un objeto generador de JavaScript.
// for await llama a next(), una Task<Optional<T>> que reanuda el cuerpo hasta el
// siguiente yield (o el final, que da un Optional vacío).

#include <coroutine>
#include <exception>
#include <memory>
#include <optional>
#include <utility>

#include "ets_async.hpp"
#include "ets_optional.hpp"

namespace ets {

template <typename T>
class AsyncGenerator {
public:
    struct promise_type;
    using Handle = std::coroutine_handle<promise_type>;
    // Al hacer yield o terminar, el control vuelve a quien pidió el valor.
    struct HandBack {
        bool await_ready() const noexcept { return false; }
        std::coroutine_handle<> await_suspend(Handle handle) const noexcept { return std::exchange(handle.promise().consumer, std::noop_coroutine()); }
        void await_resume() const noexcept {}
    };
    struct promise_type {
        std::optional<T> current;
        std::coroutine_handle<> consumer = std::noop_coroutine();
        AsyncGenerator get_return_object() { return AsyncGenerator(Handle::from_promise(*this)); }
        // Como en JavaScript, el cuerpo no empieza hasta el primer next().
        std::suspend_always initial_suspend() noexcept { return {}; }
        HandBack final_suspend() noexcept { return {}; }
        template <typename U>
        HandBack yield_value(U&& value) { current.emplace(std::forward<U>(value)); return {}; }
        void return_void() noexcept {}
        void unhandled_exception() { std::terminate(); }
    };
    struct NextAwaiter {
        Handle handle;
        bool await_ready() const noexcept { return !handle || handle.done(); }
        std::coroutine_handle<> await_suspend(std::coroutine_handle<> consumer) noexcept {
            handle.promise().consumer = consumer; handle.promise().current.reset(); return handle;
        }
        Optional<T> await_resume() {
            if (!handle || handle.done() || !handle.promise().current) return Optional<T>::none();
            T value = std::move(*handle.promise().current); handle.promise().current.reset(); return Optional<T>::some(std::move(value));
        }
    };

    AsyncGenerator() = default;
    explicit AsyncGenerator(Handle handle) : state(std::make_shared<State>(handle)) {}

    Task<Optional<T>> next() const {
        auto keep = state;  // el estado vive mientras se espera el valor
        co_return co_await NextAwaiter{keep ? keep->handle : Handle{}};
    }
    bool operator==(const AsyncGenerator& other) const { return state == other.state; }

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

template <typename T>
Task<Optional<T>> async_generator_next(const AsyncGenerator<T>& generator) { return generator.next(); }

}  // namespace ets
