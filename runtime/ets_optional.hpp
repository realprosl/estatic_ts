// `ets::Optional<T>` — envoltura de `std::optional<T>` con API ergonómica
// estilo TypeScript/Rust.
//
// `T | undefined` y `T | null` se modelan con `Optional<T>`, que cuando está
// vacío recuerda cuál de los dos es (un std::variant). Esto desbloquea
// `??` (nullish coalescing) y `?.` (optional chaining) en el dialecto.
//
// API:
//   isPresent()         → bool
//   valueOr(default)    → T
//   map(f)              → Optional<U>          (f: T → U)
//   andThen(f)          → Optional<U>          (f: T → Optional<U>)
//   orElse(other)       → Optional<T>          (si vacío, devuelve other)
//
// Construcción:
//   ets::Optional<T>::some(value)
//   ets::Optional<T>::none()
//   ets::Optional<T>::of(optional<T>)         (wrapper de std::optional)

#pragma once
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <optional>
#include <functional>
#include <type_traits>
#include <utility>
#include <variant>

namespace ets {
// ¿Distingue el programa null de undefined? Lo pone el código generado si escribe null.
inline bool null_aware = false;

// Por qué está vacío un Optional: undefined; null; o lo que en JavaScript es null y este dialecto
// daba como undefined (text.match(…), un null de JSON), que es null solo si el programa lo distingue.
enum class Empty : std::uint8_t { Undefined, Null, Missing };

template <typename T>
class Optional {
public:
    Optional() : storage_(std::in_place_index<0>) {}                                 // None
    Optional(const T& value) : storage_(std::in_place_index<1>, value) {}            // Some(value)
    Optional(T&& value) : storage_(std::in_place_index<1>, std::move(value)) {}      // Some(move)
    static Optional some(const T& value) { return Optional(value); }
    static Optional some(T&& value) { return Optional(std::move(value)); }
    static Optional none() { return Optional(); }
    static Optional null() { return Optional(Empty::Null, 0); }
    static Optional missing() { return Optional(Empty::Missing, 0); }
    // Vacío por lo mismo que other.
    template <typename U> static Optional empty(const Optional<U>& other) { return Optional(other.reason(), 0); }
    template <typename U>
    static Optional of(const std::optional<U>& opt) {
        if (opt.has_value()) return Optional(*opt);
        return Optional();
    }
    bool isPresent() const noexcept { return storage_.index() == 1; }
    bool isEmpty() const noexcept { return storage_.index() != 1; }
    Empty reason() const noexcept { return storage_.index() == 0 ? *std::get_if<0>(&storage_) : Empty::Undefined; }
    bool isNull() const noexcept { return isEmpty() && (reason() == Empty::Null || (reason() == Empty::Missing && null_aware)); }
    bool isUndefined() const noexcept { return isEmpty() && !isNull(); }
    T& value() & { check(); return *std::get_if<1>(&storage_); }
    const T& value() const & { check(); return *std::get_if<1>(&storage_); }
    T&& value() && { check(); return std::move(*std::get_if<1>(&storage_)); }
    T valueOr(const T& defaultValue) const { return isPresent() ? value() : defaultValue; }
    // #246: devuelve el contenido y deja este Optional vacío.
    Optional take() { Optional out; std::swap(out.storage_, storage_); return out; }
    template <typename F>
    auto map(F&& f) const -> Optional<decltype(f(std::declval<T>()))> {
        if (isPresent()) return Optional<decltype(f(std::declval<T>()))>(f(value()));
        return Optional<decltype(f(std::declval<T>()))>::none();
    }
    template <typename F>
    auto andThen(F&& f) const -> typename std::decay_t<decltype(f(std::declval<T>()))> {
        using Return = typename std::decay_t<decltype(f(std::declval<T>()))>;
        if (isPresent()) return f(value());
        return Return::none();
    }
    Optional<T> orElse(const Optional<T>& other) const {
        return isPresent() ? *this : other;
    }
    // Operador == para comparaciones: dos vacíos son iguales si lo son por lo mismo (null !== undefined).
    bool operator==(const Optional& other) const { return isPresent() ? other.isPresent() && value() == other.value() : other.isEmpty() && isNull() == other.isNull(); }
    bool operator!=(const Optional& other) const { return !(*this == other); }
private:
    Optional(Empty reason, int) : storage_(std::in_place_index<0>, reason) {}
    void check() const {
        if (isPresent()) return;
#if defined(__cpp_exceptions)
        throw std::bad_optional_access();
#else
        std::fputs(isNull() ? "TypeError: el valor es null\n" : "TypeError: el valor es undefined\n", stderr);
        std::abort();
#endif
    }
    std::variant<Empty, T> storage_;
};
}

// Constructor explícito para `None`.
template <typename T>
inline ets::Optional<T> makeNone() { return ets::Optional<T>::none(); }

template <typename T>
inline ets::Optional<T> makeSome(const T& value) { return ets::Optional<T>::some(value); }

template <typename T>
inline ets::Optional<T> makeSome(T&& value) { return ets::Optional<T>::some(std::forward<T>(value)); }

// Helpers globales estilo TypeScript para `Optional<T>`. El dialecto no
// soporta métodos sobre tipos genéricos (`Optional<T>.some(...)` no se
// puede escribir todavía), así que se exponen como funciones libres.
// Cada helper preserva el tipo genérico a través de la firma del
// type-checker del dialecto (que infiere T del contexto).
template <typename T>
inline ets::Optional<T> optionalSome(const T& value) { return ets::Optional<T>::some(value); }

template <typename T>
inline ets::Optional<T> optionalNone() { return ets::Optional<T>::none(); }

template <typename T>
inline bool optionalIsPresent(const ets::Optional<T>& opt) { return opt.isPresent(); }

template <typename T>
inline T optionalValueOr(const ets::Optional<T>& opt, const T& defaultValue) { return opt.valueOr(defaultValue); }

template <typename T, typename F>
inline auto optionalMap(const ets::Optional<T>& opt, F&& f) {
    return opt.map(std::forward<F>(f));
}

template <typename T, typename F>
inline auto optionalAndThen(const ets::Optional<T>& opt, F&& f) {
    return opt.andThen(std::forward<F>(f));
}

template <typename T>
inline ets::Optional<T> optionalOrElse(const ets::Optional<T>& opt, const ets::Optional<T>& other) {
    return opt.orElse(other);
}
