#pragma once

// Generadores (#240): `function*` es una corutina C++20 que hace co_yield.
// ets::Generator<T> es copiable y las copias comparten el mismo estado (como un
// objeto generador de JavaScript); el frame se libera con la última copia.
// for…of llama a advance() (reanuda hasta el siguiente yield) y lee value().

#include <coroutine>
#include <exception>
#include <memory>
#include <optional>
#include <utility>

namespace ets {

template <typename T>
class Generator {
public:
    struct promise_type {
        std::optional<T> current;
        Generator get_return_object() { return Generator(std::coroutine_handle<promise_type>::from_promise(*this)); }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        template <typename U>
        std::suspend_always yield_value(U&& value) {
            current.emplace(std::forward<U>(value));
            return {};
        }
        void return_void() noexcept {}
        void unhandled_exception() { std::terminate(); }
    };
    using Handle = std::coroutine_handle<promise_type>;

    Generator() = default;
    explicit Generator(Handle handle) : state(std::make_shared<State>(handle)) {}

    // Reanuda hasta el siguiente yield; false si el generador ya terminó.
    bool advance() {
        if (!state || !state->handle || state->handle.done()) return false;
        state->handle.promise().current.reset();
        state->handle.resume();
        return !state->handle.done();
    }
    T& value() { return *state->handle.promise().current; }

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

}  // namespace ets
