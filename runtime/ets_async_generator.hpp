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
#include <type_traits>
#include <utility>

#include "ets_async.hpp"
#include "ets_optional.hpp"
#include "ets_generator.hpp"

namespace ets {

template <typename T, typename N = void>
class AsyncGenerator {
public:
    struct promise_type;
    using Handle = std::coroutine_handle<promise_type>;
    // Al hacer yield o terminar, el control vuelve a quien pidió el valor.
    struct HandBack {
        promise_type* promise = nullptr;
        bool await_ready() const noexcept { return false; }
        std::coroutine_handle<> await_suspend(Handle handle) const noexcept { return std::exchange(handle.promise().consumer, std::noop_coroutine()); }
        // Con AsyncGenerator<T, N>, el yield vale lo que pasó next(v).
        auto await_resume() const {
            if constexpr (std::is_void_v<N>) return;
            else { Optional<N> value = std::move(promise->sent); promise->sent = Optional<N>::none(); return value; }
        }
    };
    struct promise_type : generator_detail::Sent<N> {
        std::optional<T> current;
        std::coroutine_handle<> consumer = std::noop_coroutine();
        AsyncGenerator get_return_object() { return AsyncGenerator(Handle::from_promise(*this)); }
        // Como en JavaScript, el cuerpo no empieza hasta el primer next().
        std::suspend_always initial_suspend() noexcept { return {}; }
        struct Final {
            bool await_ready() const noexcept { return false; }
            std::coroutine_handle<> await_suspend(Handle handle) const noexcept { return std::exchange(handle.promise().consumer, std::noop_coroutine()); }
            void await_resume() const noexcept {}
        };
        Final final_suspend() noexcept { return {}; }
        template <typename U>
        HandBack yield_value(U&& value) { current.emplace(std::forward<U>(value)); return HandBack{this}; }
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
    struct NextAwaiter {
        Handle handle;
        bool await_ready() const noexcept { return !handle || handle.done(); }
        std::coroutine_handle<> await_suspend(std::coroutine_handle<> consumer) noexcept {
            handle.promise().consumer = consumer; handle.promise().current.reset(); return handle;
        }
        Optional<T> await_resume() {
#if defined(ETS_EXCEPTIONS)
            if (handle) handle.promise().rethrow();
#endif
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
    // g.next() / g.next(v): Promise<IteratorResult<T>>.
    Task<IteratorResult<T>> result() const {
        Optional<T> value = co_await next(); IteratorResult<T> out; out.done = !value.isPresent(); out.value = std::move(value); co_return out;
    }
    template <typename V>
    Task<IteratorResult<T>> result(V sent) const {
        if (state && state->handle && !state->handle.done()) state->handle.promise().sent = Optional<N>::some(std::move(sent));
        Optional<T> value = co_await next(); IteratorResult<T> out; out.done = !value.isPresent(); out.value = std::move(value); co_return out;
    }
    // Salir de un for await con break: no da más valores.
    void close() { if (state && state->handle) { state->handle.destroy(); state->handle = {}; } }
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

template <typename T, typename N>
Task<Optional<T>> async_generator_next(const AsyncGenerator<T, N>& generator) { return generator.next(); }
template <typename T, typename N>
Task<IteratorResult<T>> async_generator_result(const AsyncGenerator<T, N>& generator) { return generator.result(); }
template <typename T, typename N, typename V>
Task<IteratorResult<T>> async_generator_result(const AsyncGenerator<T, N>& generator, V sent) { return generator.result(std::move(sent)); }

}  // namespace ets
