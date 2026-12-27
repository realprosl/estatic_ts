#pragma once
// Promesas dentro de un any (docs/any.md). En C++ una tarea solo se puede esperar una vez; en un any,
// las veces que haga falta: el primero que llega apunta su resultado y los demás lo leen.
#include <coroutine>
#include <exception>
#include "ets_any.hpp"
#include "ets_async.hpp"

namespace ets::ir {
struct Later {
    bool settled = false, handled = false; Any value; std::exception_ptr failure; std::vector<std::coroutine_handle<>> waiting;
    Later() = default; Later(Later&&) = default;
    // Un rechazo que nadie espera termina el programa, como en Node.
    ~Later() { if (failure && !handled) std::rethrow_exception(failure); }
    void finish() { settled = true; auto all = std::move(waiting); waiting.clear(); for (auto next : all) next.resume(); }
};
extern const AnyType later_type;
inline Later& as_later(const Any& value) { return *static_cast<Later*>(value.body()); }
struct LaterWait {
    Any promise;
    bool await_ready() const noexcept { return as_later(promise).settled; }
    void await_suspend(std::coroutine_handle<> next) const { as_later(promise).handled = true; as_later(promise).waiting.push_back(next); }
    Any await_resume() const { Later& it = as_later(promise); it.handled = true; if (it.failure) std::rethrow_exception(it.failure); return it.value; }
};
template<class T> ets::Task<void> any_settle(ets::Task<T> task, Any promise) {
#if defined(ETS_EXCEPTIONS)
    try {
#endif
        if constexpr (std::is_void_v<T>) co_await std::move(task); else { T made = co_await std::move(task); as_later(promise).value = any_from_moved<T>(std::move(made)); }
#if defined(ETS_EXCEPTIONS)
    } catch (...) { as_later(promise).failure = std::current_exception(); }
#endif
    as_later(promise).finish();
}
template<class T> Any any_promise(ets::Task<T> task) { Any out = any_box(&later_type, Later{}); { auto running = any_settle<T>(std::move(task), out); } return out; }
// await x: un valor que no es una promesa se espera igual.
inline ets::Task<Any> any_await(Any value) { while (value.type == &later_type) value = co_await LaterWait{value}; co_return value; }
template<class D> plain_t<D> any_task(Any value) { using T = typename is_task<D>::value_type; if constexpr (std::is_void_v<T>) co_await any_await(std::move(value)); else { const Any made = co_await any_await(std::move(value)); co_return any_to<T>(made, "el valor de una promesa"); } }
template<class D> bool any_task_into(const Any& value, plain_t<D>& out, Miss& miss) { if (value.type != &later_type) return miss.fail("Promise", value); auto made = any_task<D>(value); out.~plain_t<D>(); new (&out) plain_t<D>(std::move(made)); return true; }
inline ets::Task<Any> any_then(Any promise, Any good, Any bad, Any last) {
    Any value; [[maybe_unused]] bool failed = false; [[maybe_unused]] std::exception_ptr failure;
#if defined(ETS_EXCEPTIONS)
    try { value = co_await any_await(promise); } catch (...) { failed = true; failure = std::current_exception(); }
    if (last.tag() == Tag::Function) { Any answer = any_invoke(last, nullptr, 0); co_await any_await(std::move(answer)); if (failed) std::rethrow_exception(failure); co_return value; }
    if (failed) { if (bad.tag() != Tag::Function || !any_caught) std::rethrow_exception(failure); const Any reason = any_caught(failure); Any answer = any_invoke(bad, &reason, 1); co_return co_await any_await(std::move(answer)); }
#else
    value = co_await any_await(promise); if (last.tag() == Tag::Function) { Any answer = any_invoke(last, nullptr, 0); co_await any_await(std::move(answer)); co_return value; }
#endif
    if (good.tag() != Tag::Function) co_return value; Any answer = any_invoke(good, &value, 1); co_return co_await any_await(std::move(answer));
}
inline Any any_promise_method(const Any& self, const std::string& name, const Any* args, std::size_t count) { const Any first = any_arg(args, count, 0); return any_promise(any_then(self, name == "then" ? first : Any(), name == "then" ? any_arg(args, count, 1) : name == "catch" ? first : Any(), name == "finally" ? first : Any())); }
inline const AnyType later_type = [] { AnyType out{Tag::Promise, &plain_id<Later>}; out.show = [](InspectContext& ctx, Head* head, int depth) { const Later& it = static_cast<Block<Later>*>(head)->value; return it.failure ? std::string("Promise { <rejected> }") : it.settled ? "Promise { " + inspect_value(ctx, it.value, depth + 1) + " }" : std::string("Promise { <pending> }"); }; return out; }();
inline const bool any_promises_ready = (any_promise_hook = &any_promise_method, true);
}  // namespace ets::ir
