#pragma once
// Storage/CFG adapters for the IR backend. Language services remain in the
// ordinary runtime headers; this file does not implement another runtime.
#include <optional>
#include <string>
#include <vector>
#include <atomic>
#include <memory>
#include <utility>
#include <functional>
#include <variant>
#include <type_traits>
#include <cstdint>
#include <bit>
#include <limits>
#include <cmath>
#include <cstdlib>
#include <cstdio>
#include <cstddef>
#if defined(__SSE2__) && defined(__x86_64__)
#include <emmintrin.h>
#endif

namespace ets {
inline std::uint32_t toUint32(double v) noexcept {
    if (!std::isfinite(v) || v == 0.0) return 0u;
    double m = std::fmod(std::trunc(v), 4294967296.0);
    if (m < 0.0) m += 4294967296.0;
    return static_cast<std::uint32_t>(m);
}
inline std::int32_t toInt32(double v) noexcept {
    return static_cast<std::int32_t>(toUint32(v));
}
// #412: a >>> b de JavaScript: ToUint32(a) >> (ToUint32(b) & 31).
inline double unsignedShiftRight(double a, double b) {
    return static_cast<double>(toUint32(a) >> (toUint32(b) & 31u));
}
// #236: never como tipo de un valor (un parámetro x: never). No hay valores
// reales: solo se construye en código que el checker ha visto inalcanzable.
struct Never {};
}  // namespace ets

namespace ets::ir {
[[noreturn]] inline void fail(const char* message) noexcept {
    std::fflush(stdout);
    std::fprintf(stderr, "estatic runtime error: %s\n", message);
    std::fflush(stderr);
    std::abort();
}
// Deep-copying indirection preserves value semantics and allows recursive
// interface containers without recursive by-value C++ layouts.
// Una caja prestada (lend) apunta a un objeto que guarda otro, un rc<T>: no lo libera. Lo
// marca el bit bajo del puntero, que siempre está libre.
template<class T> class Box {
    std::uintptr_t bits_ = 0;
    T* pointer() const { return reinterpret_cast<T*>(bits_ & ~std::uintptr_t(1)); }
    void release() { static_assert(sizeof(T) > 0); if (bits_ != 0 && !lent()) delete pointer(); bits_ = 0; }
    void own(T* value) { bits_ = reinterpret_cast<std::uintptr_t>(value); }
public:
    using value_type = T;
    Box() = default;
    explicit Box(T value) { own(new T(std::move(value))); }
    static Box lend(const T* object) { Box box; box.bits_ = reinterpret_cast<std::uintptr_t>(object) | 1; return box; }
    bool lent() const { return (bits_ & 1) != 0; }
    Box(const Box& other) { if (other.bits_ != 0) own(new T(*other.pointer())); }
    Box(Box&& other) noexcept : bits_(std::exchange(other.bits_, 0)) {}
    Box& operator=(const Box& other) { if (this != &other) { Box copy(other); release(); bits_ = std::exchange(copy.bits_, 0); } return *this; }
    Box& operator=(Box&& other) noexcept { if (this != &other) { release(); bits_ = std::exchange(other.bits_, 0); } return *this; }
    ~Box() { release(); }
    T& get() { if (bits_ == 0) fail("dereference of empty interface box"); return *pointer(); }
    const T& get() const { if (bits_ == 0) fail("dereference of empty interface box"); return *pointer(); }
    bool operator==(const Box& other) const { return (bits_ == 0) == (other.bits_ == 0) && (bits_ == 0 || *pointer() == *other.pointer()); }
};

// emplace also handles non-assignable runtime types such as Task<T>.
// An empty slot is the logical initialization flag used by dropRemaining.
template<class T> struct Slot {
    std::optional<T> value;
    T& get() { if (!value) fail("use of uninitialized or moved value"); return *value; }
    const T& get() const { if (!value) fail("use of uninitialized or moved value"); return *value; }
    template<class U> void set(U&& next) {
        if constexpr (std::is_assignable_v<T&, U&&>) {
            if (value) { *value = std::forward<U>(next); return; }
        }
        value.emplace(std::forward<U>(next));
    }
    T take() { T next = std::move(get()); value.reset(); return next; }
    void drop() noexcept { value.reset(); }
    bool operator==(const Slot&) const = default;
};
// Un tipo trivial: escalares, punteros y structs de ellos.
template<class T> inline constexpr bool plain_storage = std::is_trivially_copyable_v<T> && std::is_trivially_destructible_v<T> && std::is_default_constructible_v<T> && std::is_copy_assignable_v<T>;
// Variable o temporal de una función. El verificador del IR garantiza que se escribe antes
// de leerse, así que un tipo trivial se guarda tal cual: sin la marca de std::optional ni
// sus comprobaciones.
template<class T, bool = plain_storage<T>> struct Local : Slot<T> {};
template<class T> struct Local<T, true> {
    T value;
    T& get() { return value; }
    const T& get() const { return value; }
    template<class U> void set(U&& next) { T fresh(std::forward<U>(next)); value = fresh; }
    T take() { return value; }
    void drop() noexcept {}
};
// valor! sobre un T | undefined vacío: dice dónde y termina.
inline bool required(bool present, const char* message) {
  if (!present) { std::fflush(stdout); std::fprintf(stderr, "%s\n", message); std::exit(1); }
  return present;
}
// o[clave] con una clave que el tipo no admite (un `as` que miente).
[[noreturn]] inline void missing_field() { required(false, "TypeError: el objeto no tiene un campo con esa clave"); std::abort(); }
// Variable compartida entre una función y las closures que le sobreviven: copiar la celda
// copia la referencia. Sin ETS_ATOMIC_REFS evita atómicas y cabe en un único puntero.
template<class T> struct CellBox {
#ifdef ETS_ATOMIC_REFS
    std::atomic<std::uint32_t> refs{1};
    void up() noexcept { refs.fetch_add(1, std::memory_order_relaxed); }
    bool down() noexcept { return refs.fetch_sub(1, std::memory_order_acq_rel) == 1; }
#else
    std::uint32_t refs{1};
    void up() noexcept { ++refs; }
    bool down() noexcept { return --refs == 0; }
#endif
    Slot<T> slot;
    CellBox() = default;
    explicit CellBox(const Slot<T>& other) : slot(other) {}
};
template<class T> struct Cell {
    CellBox<T>* box = nullptr;
    Cell() = default;
    explicit Cell(CellBox<T>* b) noexcept : box(b) { if (box) box->up(); }
    Cell(const Cell& other) noexcept : box(other.box) { if (box) box->up(); }
    Cell(Cell&& other) noexcept : box(other.box) { other.box = nullptr; }
    Cell& operator=(const Cell& other) noexcept {
        if (other.box) other.box->up();
        drop();
        box = other.box;
        return *this;
    }
    Cell& operator=(Cell&& other) noexcept {
        if (this != &other) { drop(); box = other.box; other.box = nullptr; }
        return *this;
    }
    ~Cell() { drop(); }
    // Para una closure: la misma celda.
    Cell handle() const noexcept { return Cell(box); }
    void renew() { drop(); box = new CellBox<T>(); }
    void copy() { CellBox<T>* next = new CellBox<T>(box->slot); drop(); box = next; }
    T& get() const { required(box && box->slot.value, "Se usa una variable antes de que tenga valor"); return *box->slot.value; }
    template<class U> void set(U&& next) { if (!box) renew(); T fresh(std::forward<U>(next)); box->slot.set(std::move(fresh)); }
    T take() const { return get(); }
    void drop() noexcept {
        CellBox<T>* old = box;
        box = nullptr;
        if (old && old->down()) delete old;
    }
};
// La de una closure que se usa a sí misma y no sale de la función: se vacía al terminar.
template<class T> struct ScopedCell : Cell<T> {
    ScopedCell() = default;
    ScopedCell(const ScopedCell&) = delete;
    ScopedCell& operator=(const ScopedCell&) = delete;
    ~ScopedCell() { clear(); }
    void renew() { clear(); Cell<T>::renew(); }
    void drop() noexcept { clear(); Cell<T>::drop(); }
private:
    void clear() noexcept { if (this->box) { std::optional<T> last = std::move(this->box->slot.value); this->box->slot.value.reset(); } }
};
// Closure const autorrecursiva sin ciclo fuerte (para std::function sin --ref-objects).
template<class FnType, class F> struct SelfFunction;
template<class R, class... A, class F> struct SelfFunction<std::function<R(A...)>, F> {
    std::shared_ptr<F> fn;
    R operator()(A... args) const {
        std::function<R(A...)> self(*this);
        return (*fn)(std::move(self), std::forward<A>(args)...);
    }
};
template<class FnType, class F> FnType self_fn(F&& fn) {
    return FnType(SelfFunction<FnType, std::remove_cvref_t<F>>{std::make_shared<std::remove_cvref_t<F>>(std::forward<F>(fn))});
}
// Campo de una clase o interfaz. Lo mismo: el checker exige que todos los campos se
// inicialicen, y una clase de escalares ocupa lo que en C++.
template<class T, bool = plain_storage<T>> struct Field : Slot<T> { bool operator==(const Field&) const = default; };
template<class T> struct Field<T, true> {
    T value{};
    T& get() { return value; }
    const T& get() const { return value; }
    template<class U> void set(U&& next) { T fresh(std::forward<U>(next)); value = fresh; }
    T take() { return value; }
    void drop() noexcept {}
    bool operator==(const Field&) const = default;
};
// --auto-ref: un parámetro por valor que llega por referencia y solo se lee.
template<class T> struct Lent {
    const T* pointer = nullptr;
    const T& get() const { return *pointer; }
    void set(const T* value) { pointer = value; }
    T take() const { return *pointer; }
    void drop() noexcept {}
};
// Views never own their referent. Moving an element leaves a valid moved-from
// object, whose eventual destruction only destroys its remaining subobjects.
template<class T> struct View {
    T* pointer;
    T& get() const { return *pointer; }
    template<class U> void set(U&& value) const {
        if constexpr (std::is_assignable_v<T&, U&&>) *pointer = std::forward<U>(value);
        else { std::destroy_at(pointer); std::construct_at(pointer, std::forward<U>(value)); }
    }
    auto take() const { return std::move(*pointer); }
    void drop() const noexcept {}
};
// La clase que guarda una interfaz (instanceof). Si ningún valor de esa clase llega a la
// interfaz, no está entre sus alternativas y la respuesta es siempre no.
template<class T, class V> struct has_class : std::false_type {};
template<class T, class... A> struct has_class<T, std::variant<A...>> : std::disjunction<std::is_same<Box<T>, A>...> {};
template<class T, class V> bool holds(const V& data) {
    if constexpr (has_class<T, V>::value) return std::holds_alternative<Box<T>>(data); else return false;
}
template<class T, class V> auto& concrete(V& data) {
    using Data = std::remove_const_t<V>;
    if constexpr (has_class<T, Data>::value) return std::get<Box<T>>(data).get();
    else { fail("invalid concrete class cast"); return *static_cast<std::conditional_t<std::is_const_v<V>, const T, T>*>(nullptr); }
}
// rc<T> con T una interfaz: guarda el objeto de su clase, compartido, y lo ve como T. Varios
// Shared de interfaces distintas pueden tener el mismo objeto; son iguales si es el mismo.
template<class I> class Shared {
    using Plain = std::remove_const_t<I>;
    std::shared_ptr<void> owner_;
    mutable Plain view_;
    // La misma vista, apuntando al mismo objeto (copiar Plain copiaría el objeto).
    static Plain again(const Plain& view) {
        return std::visit([](const auto& box) -> Plain {
            using B = std::remove_cvref_t<decltype(box)>;
            if constexpr (std::is_same_v<B, std::monostate>) return Plain{};
            else return Plain{decltype(Plain::data){std::in_place_type<B>, B::lend(&box.get())}};
        }, view.data);
    }
    template<class J> friend class Shared;
    template<class J> friend class WeakShared;
    Shared(std::shared_ptr<void> owner, Plain view) : owner_(std::move(owner)), view_(std::move(view)) {}
public:
    using element_type = I;
    Shared(const Shared& other) : owner_(other.owner_), view_(again(other.view_)) {}
    Shared(Shared&&) noexcept = default;
    Shared& operator=(const Shared& other) { if (this != &other) { Plain view = again(other.view_); owner_ = other.owner_; view_ = std::move(view); } return *this; }
    Shared& operator=(Shared&&) noexcept = default;
    template<class A> static Shared of(const std::shared_ptr<A>& object) {
        using B = Box<std::remove_const_t<A>>;
        return Shared(std::const_pointer_cast<std::remove_const_t<A>>(object), Plain{decltype(Plain::data){std::in_place_type<B>, B::lend(object.get())}});
    }
    // De un valor recién hecho: pasa a vivir en el rc.
    static Shared own(Plain value) {
        return std::visit([](auto& box) -> Shared {
            using B = std::remove_cvref_t<decltype(box)>;
            if constexpr (std::is_same_v<B, std::monostate>) fail("cannot own empty interface value");
            else return of(std::make_shared<typename B::value_type>(std::move(box.get())));
        }, value.data);
    }
    // De otra interfaz (o de Shared<T> a Shared<const T>): el mismo objeto.
    template<class J> static Shared from(const Shared<J>& other) {
        if constexpr (std::is_same_v<Plain, std::remove_const_t<J>>) return Shared(other.owner_, again(other.view_));
        else return std::visit([&](const auto& box) -> Shared {
            using B = std::remove_cvref_t<decltype(box)>;
            if constexpr (!std::is_same_v<B, std::monostate>) if constexpr (has_class<typename B::value_type, decltype(Plain::data)>::value) return Shared(other.owner_, Plain{decltype(Plain::data){std::in_place_type<B>, B::lend(&box.get())}});
            fail("incompatible shared interface conversion");
        }, other.view_.data);
    }
    template<class J> requires std::is_same_v<const J, I> Shared(const Shared<J>& other) : Shared(from(other)) {}
    // De vuelta a su clase, tras un instanceof.
    template<class A> std::shared_ptr<A> as() const { return std::shared_ptr<A>(owner_, &concrete<std::remove_const_t<A>>(view_.data)); }
    I& operator*() const { return view_; }
    I* operator->() const { return &view_; }
    explicit operator bool() const { return owner_ != nullptr; }
    const void* get() const { return owner_.get(); }
    template<class J> bool operator==(const Shared<J>& other) const { return get() == other.get(); }
};
template<class I> class WeakShared {
    std::weak_ptr<void> owner_; I view_;
public:
    WeakShared(const Shared<I>& object) : owner_(object.owner_), view_(Shared<I>::again(object.view_)) {}
    WeakShared(const WeakShared& other) : owner_(other.owner_), view_(Shared<I>::again(other.view_)) {}
    WeakShared(WeakShared&&) noexcept = default;
    WeakShared& operator=(const WeakShared& other) { if (this != &other) { I view = Shared<I>::again(other.view_); owner_ = other.owner_; view_ = std::move(view); } return *this; }
    WeakShared& operator=(WeakShared&&) noexcept = default;
    Shared<I> lock() const { if (auto owner = owner_.lock()) return Shared<I>(std::move(owner), Shared<I>::again(view_)); return Shared<I>(nullptr, I{}); }
    bool operator==(const WeakShared& other) const { return !owner_.owner_before(other.owner_) && !other.owner_.owner_before(owner_); }
};
// Primera alternativa de una interfaz, con su registro vacío.
template<class V> V fresh() { return V{std::in_place_index<0>, typename std::variant_alternative_t<0, V>::value_type{}}; }
template<class T> View<T> view(T& value) { return {std::addressof(value)}; }
template<class T> T& read(T& value) { return value; }
template<class T> const T& read(const T* value) { return *value; }
template<class T> T& read(T* value) { return *value; }
template<class T> const T& read(const std::unique_ptr<T>& value) { return *value; }

// vector<bool> has proxy elements, which cannot implement ref<boolean>.
// This storage-only wrapper keeps real addressable bools and reuses vector APIs.
struct Boolean {
    bool value=false;
    Boolean()=default;
    Boolean(bool input):value(input){}
    operator bool() const {return value;}
};
inline bool& read(Boolean& value){return value.value;}
inline const bool& read(const Boolean& value){return value.value;}
template<class T> T& read(std::unique_ptr<T>& value){return *value;}

// Defined wrapping for integer arithmetic, including signed overflow. Ordinary
// C++ promotions must not silently change the IR's explicit numeric widths.
template<class T, class U> T cast(U value) {
    if constexpr (std::is_integral_v<T> && std::is_integral_v<U> && !std::is_same_v<T,bool>) {
        using Unsigned = std::make_unsigned_t<T>;
        return std::bit_cast<T>(static_cast<Unsigned>(value));
    } else if constexpr(std::is_integral_v<T> && !std::is_same_v<T,bool> && std::is_floating_point_v<U>) {
        // Same representability rule as compiler/checker/comptime.ts.
        const long double truncated=std::trunc(static_cast<long double>(value));
        const long double upper=std::ldexp(1.0L,sizeof(T)*8-(std::is_signed_v<T>?1:0));
        const long double lower=std::is_signed_v<T>?-upper:0;
        if(!std::isfinite(truncated)||truncated<lower||truncated>=upper)fail("numeric conversion out of range for target integer type");
        return static_cast<T>(truncated);
    } else return static_cast<T>(value);
}
// #467: índice de array/tupla homogénea. Los enteros pasan tal cual (uno
// negativo da un size_t enorme y lo rechaza la comprobación de rango de at()).
// Un double se trunca hacia cero (1.5 -> 1, -0.5 -> 0); NaN, infinitos y valores
// <= -1 dan un índice fuera de rango, así que at() aborta. Convertir esos valores
// con static_cast sería comportamiento indefinido.
template<class T> inline std::size_t subscript(T value) {
    if constexpr (std::is_floating_point_v<T>) {
#if defined(__SSE2__) && defined(__x86_64__)
        // cvttsd2si está definida para todo double: devuelve INT64_MIN si no cabe.
        // Sin ramas propias; basta la comprobación de rango de at().
        // El asm vacío oculta el valor al optimizador: con una constante, GCC
        // calcula el intrínseco al compilar y convierte NaN en 0.
        double x = static_cast<double>(value);
        if (__builtin_constant_p(x)) {
            if (!(x > -1.0 && x < 9223372036854775808.0)) return static_cast<std::size_t>(-1);
            return static_cast<std::size_t>(static_cast<std::int64_t>(x));
        }
        __asm__("" : "+x"(x));
        return static_cast<std::size_t>(_mm_cvttsd_si64(_mm_set_sd(x)));
#else
        // 2^63 en 64 bits; 2^32 con size_t de 32 bits (para que no dé la vuelta).
        constexpr double limit = sizeof(std::size_t) >= 8 ? 9223372036854775808.0 : 4294967296.0;
        const double x = static_cast<double>(value);
        if (!(x > -1.0 && x < limit)) return static_cast<std::size_t>(-1);
        return static_cast<std::size_t>(static_cast<std::int64_t>(x));
#endif
    } else return static_cast<std::size_t>(value);
}
// Elemento de array/tupla homogénea con el índice ya convertido. Con -DETS_UNCHECKED
// (etsc --unchecked) no se comprueba el rango: fuera de rango es comportamiento indefinido.
template<class C, class I> inline decltype(auto) item(C&& container, I index) {
#ifdef ETS_UNCHECKED
    return container[subscript(index)];
#else
    return container.at(subscript(index));
#endif
}
// #472: funciones con bucles versionados (copia sin comprobación de rango) se optimizan con -O3 (vectorización)
// aunque el resto vaya con -O2.
#if defined(__GNUC__) && !defined(__clang__)
#define ETS_VECTORIZE __attribute__((optimize("O3")))
#else
#define ETS_VECTORIZE
#endif
// #472: acceso sin comprobación de rango, solo tras una guarda de bucle (in_range) que ya lo ha comprobado.
template<class C, class I> inline decltype(auto) raw_item(C&& container, I index) { return container[subscript(index)]; }
// Aritmética i64 para las guardas: ok pasa a false si el resultado no cabe (la guarda falla y el bucle conserva at()).
inline std::int64_t xadd(bool& ok, std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_add_overflow(a, b, &r)) ok = false; return r; }
inline std::int64_t xsub(bool& ok, std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_sub_overflow(a, b, &r)) ok = false; return r; }
inline std::int64_t xmul(bool& ok, std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_mul_overflow(a, b, &r)) ok = false; return r; }
// #467: aritmética de índices en i64 con saturación (si no cabe, el índice sale enorme y at() aborta).
inline std::int64_t sat_add(std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_add_overflow(a, b, &r)) return b < 0 ? INT64_MIN : INT64_MAX; return r; }
inline std::int64_t sat_sub(std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_sub_overflow(a, b, &r)) return b > 0 ? INT64_MIN : INT64_MAX; return r; }
inline std::int64_t sat_mul(std::int64_t a, std::int64_t b) { std::int64_t r; if (__builtin_mul_overflow(a, b, &r)) return ((a < 0) != (b < 0)) ? INT64_MIN : INT64_MAX; return r; }
inline bool in_range(std::int64_t lo, std::int64_t hi, std::size_t size) { return lo >= 0 && hi >= lo && static_cast<std::uint64_t>(hi) < static_cast<std::uint64_t>(size); }
template<class T> T add(T a, T b) {
    if constexpr(std::is_integral_v<T>) { using U=std::make_unsigned_t<T>; return cast<T>(U(a)+U(b)); }
    else return a+b;
}
template<class T> T sub(T a, T b) {
    if constexpr(std::is_integral_v<T>) { using U=std::make_unsigned_t<T>; return cast<T>(U(a)-U(b)); }
    else return a-b;
}
template<class T> T mul(T a, T b) {
    if constexpr(std::is_integral_v<T>) { using U=std::make_unsigned_t<T>; return cast<T>(U(a)*U(b)); }
    else return a*b;
}
template<class T> T divide(T a, T b) {
    if constexpr(std::is_integral_v<T>) {
        if (!b) fail("integer division by zero");
        if constexpr(std::is_signed_v<T>) if(a==std::numeric_limits<T>::min() && b==T(-1)) return a;
    }
    return a/b;
}
// Un resto cero lleva el signo del dividendo, como en JavaScript (-14 % 7 es -0).
#if defined(__GNUC__)
#define ETS_IR_INLINE [[gnu::always_inline]] inline
#else
#define ETS_IR_INLINE inline
#endif
template<class T> ETS_IR_INLINE T remainder(T a, T b) {
    if constexpr(std::is_integral_v<T>) {
        if (!b) fail("integer remainder by zero");
        if constexpr(std::is_signed_v<T>) if(a==std::numeric_limits<T>::min() && b==T(-1)) return 0;
        return a%b;
    } else {
        // Atajo exacto (#285): con dos enteros de |x| <= 2^53 (lo habitual en
        // `i % n`) el resto entero coincide con fmod y es ~10 veces más rápido.
        // Siempre integrado: con `n` constante no queda ninguna división.
        // NaN, infinitos, fracciones y divisor 0 siguen por fmod.
        constexpr T limit = T(9007199254740992.0);
        if (a >= -limit && a <= limit && b >= -limit && b <= limit) {
            const long long ia = static_cast<long long>(a), ib = static_cast<long long>(b);
            if (ib != 0 && static_cast<T>(ia) == a && static_cast<T>(ib) == b) {
                const long long r = ia % ib;
                return r == 0 ? std::copysign(T(0), a) : static_cast<T>(r);
            }
        }
        return std::fmod(a,b);
    }
}
// a ** b como en JavaScript: NaN si el exponente es NaN, y (±1) ** ±Infinity es NaN
// (std::pow da 1). En enteros, potencia exacta con desbordamiento modular; un
// exponente negativo da la parte entera (0 salvo para 1 y -1).
template<class T> T power(T a, T b) {
    if constexpr(std::is_integral_v<T>) {
        if constexpr(std::is_signed_v<T>) if (b < 0) { if (a == 0) fail("zero raised to negative integer exponent"); if (a == 1) return 1; if (a == -1) return (b % 2) ? T(-1) : T(1); return 0; }
        using U=std::make_unsigned_t<T>; U result=1, base=U(a); auto e=b;
        while (e > 0) { if (e & 1) result = U(result*base); base = U(base*base); e = e >> 1; }
        return cast<T>(result);
    } else {
        if (std::isnan(b)) return std::numeric_limits<T>::quiet_NaN();
        if (std::isinf(b) && std::fabs(a) == T(1)) return std::numeric_limits<T>::quiet_NaN();
        return std::pow(a, b);
    }
}
template<class T> T bitNot(T a) {
    if constexpr (std::is_floating_point_v<T>) {
        return static_cast<T>(~ets::toInt32(static_cast<double>(a)));
    } else {
        return static_cast<T>(~a);
    }
}
template<class T> T bitAnd(T a, T b) {
    if constexpr (std::is_floating_point_v<T>) {
        return static_cast<T>(ets::toInt32(static_cast<double>(a)) & ets::toInt32(static_cast<double>(b)));
    } else {
        return static_cast<T>(a & b);
    }
}
template<class T> T bitOr(T a, T b) {
    if constexpr (std::is_floating_point_v<T>) {
        return static_cast<T>(ets::toInt32(static_cast<double>(a)) | ets::toInt32(static_cast<double>(b)));
    } else {
        return static_cast<T>(a | b);
    }
}
template<class T> T bitXor(T a, T b) {
    if constexpr (std::is_floating_point_v<T>) {
        return static_cast<T>(ets::toInt32(static_cast<double>(a)) ^ ets::toInt32(static_cast<double>(b)));
    } else {
        return static_cast<T>(a ^ b);
    }
}
template<class T, class U> T shiftLeft(T a, U b) {
    if constexpr (std::is_floating_point_v<T>) {
        const std::uint32_t lhs = ets::toUint32(static_cast<double>(a));
        const std::uint32_t rhs = ets::toUint32(static_cast<double>(b)) & 31u;
        return static_cast<T>(static_cast<std::int32_t>(lhs << rhs));
    } else {
        if (b < 0 || static_cast<std::size_t>(b) >= sizeof(T) * 8) fail("integer shift count out of range");
        using Unsigned = std::make_unsigned_t<T>;
        return cast<T>(static_cast<Unsigned>(a) << static_cast<unsigned>(b));
    }
}
template<class T, class U> T shiftRight(T a, U b) {
    if constexpr (std::is_floating_point_v<T>) {
        const std::int32_t lhs = ets::toInt32(static_cast<double>(a));
        const std::uint32_t rhs = ets::toUint32(static_cast<double>(b)) & 31u;
        return static_cast<T>(lhs >> rhs);
    } else {
        if (b < 0 || static_cast<std::size_t>(b) >= sizeof(T) * 8) fail("integer shift count out of range");
        return static_cast<T>(a >> static_cast<unsigned>(b));
    }
}
template<class Self, class Push>
inline void drain_self_unique(std::unique_ptr<Self>& head, Push&& push) noexcept {
    if (!head) return;
    std::unique_ptr<Self> cur = std::move(head);
    std::vector<std::unique_ptr<Self>> work;
    while (cur) {
        std::unique_ptr<Self> next;
        push(*cur, [&](std::unique_ptr<Self>& child) {
            if (!child) return;
            if (!next) next = std::move(child);
            else work.push_back(std::move(child));
        });
        cur.reset();
        if (next) cur = std::move(next);
        else if (!work.empty()) { cur = std::move(work.back()); work.pop_back(); }
    }
}
template<class Self, class Push>
inline void drain_self_shared(std::shared_ptr<Self>& head, Push&& push) noexcept {
    if (!head || head.use_count() != 1) return;
    std::shared_ptr<Self> cur = std::move(head);
    std::vector<std::shared_ptr<Self>> work;
    while (cur && cur.use_count() == 1) {
        std::shared_ptr<Self> next;
        push(*cur, [&](std::shared_ptr<Self>& child) {
            if (!child || child.use_count() != 1) return;
            if (!next) next = std::move(child);
            else work.push_back(std::move(child));
        });
        cur.reset();
        if (next) cur = std::move(next);
        else if (!work.empty()) { cur = std::move(work.back()); work.pop_back(); }
    }
}
#if defined(ETS_RUNTIME_PRECOMPILED) && !defined(ETS_CORE_IMPL)
extern template struct Slot<double>;
extern template struct Slot<bool>;
extern template struct Slot<std::string>;
extern template struct Slot<std::int64_t>;
extern template struct Slot<std::int32_t>;
#endif
}
template<class I> struct std::hash<ets::ir::Shared<I>> {
    std::size_t operator()(const ets::ir::Shared<I>& value) const noexcept { return std::hash<const void*>{}(value.get()); }
};
