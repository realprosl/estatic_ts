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
    void finish() { settled = true; auto all = std::move(waiting); waiting.clear(); for (auto next : all) ets::defaultEventLoop.resumeLater(next); }
};
extern const AnyType later_type;
inline Later& as_later(const Any& value) { return *static_cast<Later*>(value.body()); }
struct LaterWait {
    Any promise;
    bool await_ready() const noexcept { return as_later(promise).settled; }
    void await_suspend(std::coroutine_handle<> next) const { as_later(promise).handled = true; as_later(promise).waiting.push_back(next); }
    Any await_resume() const { Later& it = as_later(promise); it.handled = true; if (it.failure) std::rethrow_exception(it.failure);
    return it.value; }
};
template<class T> ets::Task<void> any_settle(ets::Task<T> task, Any promise) {
#if defined(ETS_EXCEPTIONS)
    try {
#endif
        if constexpr (std::is_void_v<T>) co_await std::move(task); else { T made = co_await std::move(task); as_later(promise).value = any_from_moved<T>(std::move(made)); }
#if defined(ETS_EXCEPTIONS)
    } catch (...) { if (ets_thread_exiting) throw; as_later(promise).failure = std::current_exception(); }
#endif
    as_later(promise).finish();
}
template<class T> Any any_promise(ets::Task<T> task) { Any out = any_box(&later_type, Later{}); { auto running = any_settle<T>(std::move(task), out); } return out; }
// await x: un valor que no es una promesa se espera igual.
inline ets::Task<Any> any_await(Any value) { while (value.type == &later_type) value = co_await LaterWait{value};
co_return value; }
template<class D> plain_t<D> any_task(Any value) { using T = typename is_task<D>::value_type; if constexpr (std::is_void_v<T>) co_await any_await(std::move(value)); else { const Any made = co_await any_await(std::move(value)); co_return any_to<T>(made, "el valor de una promesa"); } }
// Promise.all, race, any y allSettled de una lista dinámica: un elemento que no es una promesa vale por sí mismo.
inline std::vector<Any> any_watched(const Any& list) { std::vector<Any> all = any_items(list); for (const Any& item : all) if (item.type == &later_type) as_later(item).handled = true;
return all; }
inline ets::Task<Any> any_all(Any list) { const std::vector<Any> all = any_watched(list); std::vector<Any> out; for (const Any& item : all) { Any made = co_await any_await(item); out.push_back(std::move(made)); } co_return any_list(std::move(out)); }
inline ets::Task<Any> any_all_settled(Any list) {
    const std::vector<Any> all = any_watched(list); std::vector<Any> out;
    for (const Any& item : all) {
        const Any entry = any_dict(); Any made; bool failed = false;
#if defined(ETS_EXCEPTIONS)
        try { made = co_await any_await(item); } catch (...) { if (ets_thread_exiting) throw; failed = true; if (any_caught) made = any_caught(std::current_exception()); }
#else
        made = co_await any_await(item);
#endif
        as_dict(entry).entries.set("status", Any(std::string(failed ? "rejected" : "fulfilled"))); as_dict(entry).entries.set(failed ? "reason" : "value", made); out.push_back(entry);
    }
    co_return any_list(std::move(out));
}
// La primera que acabe (race) o la primera que vaya bien (any).
inline ets::Task<void> any_watch(Any item, Any out, std::shared_ptr<std::size_t> left) {
    Any made; std::exception_ptr failure;
#if defined(ETS_EXCEPTIONS)
    try { made = co_await any_await(item); } catch (...) { if (ets_thread_exiting) throw; failure = std::current_exception(); }
#else
    made = co_await any_await(item);
#endif
    Later& later = as_later(out); if (later.settled || (failure && left && --*left > 0)) co_return;
    later.value = std::move(made); later.failure = failure; later.finish();
}
inline ets::Task<Any> any_first(Any list, bool good) { const Any out = any_box(&later_type, Later{}); const std::vector<Any> all = any_watched(list); const auto left = good ? std::make_shared<std::size_t>(all.size()) : std::shared_ptr<std::size_t>(); for (const Any& item : all) auto running = any_watch(item, out, left);
return any_await(out); }
inline ets::Task<Any> any_race(Any list) { return any_first(std::move(list), false); }
inline ets::Task<Any> any_any(Any list) { return any_first(std::move(list), true); }
template<class T> ets::Task<Any> any_listed(ets::Task<T> task) { T made = co_await std::move(task); co_return any_from<T>(made); }
inline ets::Task<Any> any_then(Any promise, Any good, Any bad, Any last) {
    Any value; [[maybe_unused]] bool failed = false; [[maybe_unused]] std::exception_ptr failure;
#if defined(ETS_EXCEPTIONS)
    try { value = co_await any_await(promise); } catch (...) { if (ets_thread_exiting) throw; failed = true; failure = std::current_exception(); }
    if (last.tag() == Tag::Function) { Any answer = any_invoke(last, nullptr, 0); co_await any_await(std::move(answer)); if (failed) std::rethrow_exception(failure);
    co_return value; }
    if (failed) { if (bad.tag() != Tag::Function || !any_caught) std::rethrow_exception(failure);
    const Any reason = any_caught(failure); Any answer = any_invoke(bad, &reason, 1); co_return co_await any_await(std::move(answer)); }
#else
    value = co_await any_await(promise); if (last.tag() == Tag::Function) { Any answer = any_invoke(last, nullptr, 0); co_await any_await(std::move(answer)); co_return value; }
#endif
    if (good.tag() != Tag::Function) co_return value;
    Any answer = any_invoke(good, &value, 1); co_return co_await any_await(std::move(answer));
}
inline Any any_promise_method(const Any& self, const std::string& name, const Any* args, std::size_t count) { const Any first = any_arg(args, count, 0); return any_promise(any_then(self, name == "then" ? first : Any(), name == "then" ? any_arg(args, count, 1) : name == "catch" ? first : Any(), name == "finally" ? first : Any())); }
inline const AnyType later_type = [] { AnyType out{Tag::Promise, &plain_id<Later>}; out.show = [](InspectContext& ctx, Head* head, int depth) { const Later& it = static_cast<Block<Later>*>(head)->value; return it.failure ? std::string("Promise { <rejected> }") : it.settled ? "Promise { " + inspect_value(ctx, it.value, depth + 1) + " }" : std::string("Promise { <pending> }"); }; return out; }();
inline const bool any_promises_ready = (any_promise_hook = &any_promise_method, true);
}  // namespace ets::ir
