#pragma once
// #241: ArrayBuffer, typed arrays y DataView.
//
// ArrayBuffer posee sus bytes. Un typed array posee los suyos (new Uint8Array(n))
// o es una vista sobre un ArrayBuffer (new Uint8Array(ref(buf))); la vista solo
// existe tras un préstamo ref<...>/constRef<...> que el checker vigila, así que
// nunca sobrevive al buffer. Copiar un typed array (también desde una vista)
// copia los bytes: la copia siempre es propia. Un DataView solo es vista.
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <utility>
#include <vector>
#include "ets_string.hpp"

namespace ets {

namespace bytes_detail {
// Sin excepciones: un error de rango termina el programa con su mensaje.
[[noreturn]] inline void fail(const std::string& message) { std::fprintf(stderr, "%s\n", message.c_str()); std::exit(1); }
inline std::size_t count(double n, const char* what) {
  if (!(n >= 0) || n != std::floor(n) || n > 9007199254740991.0) bytes_detail::fail(std::string("RangeError: ") + what + " inválido");
  return static_cast<std::size_t>(n);
}
// ToInt8/ToUint8/... de ECMAScript: trunca y reduce módulo 2^bits.
template <class T> T to_element(double v) {
  if constexpr (std::is_floating_point_v<T>) return static_cast<T>(v);
  else {
    if (!std::isfinite(v)) return T{0};
    const double bits = std::ldexp(1.0, int(sizeof(T) * 8));
    double m = std::fmod(std::trunc(v), bits); if (m < 0) m += bits;
    if constexpr (std::is_signed_v<T>) { if (m >= bits / 2) m -= bits; return static_cast<T>(static_cast<long long>(m)); }
    else return static_cast<T>(static_cast<unsigned long long>(m));
  }
}
// Índices relativos de slice/fill: negativos desde el final, acotados a [0, n].
inline std::size_t relative(double v, std::size_t n) {
  if (std::isnan(v)) return 0;
  double r = std::trunc(v); if (r < 0) r = std::max(0.0, double(n) + r);
  return r > double(n) ? n : static_cast<std::size_t>(r);
}
}  // namespace bytes_detail

struct ArrayBuffer {
  std::vector<std::uint8_t> bytes;
  ArrayBuffer() = default;
  explicit ArrayBuffer(std::size_t n) : bytes(n, 0) {}
  bool operator==(const ArrayBuffer& other) const { return this == &other; }
};

template <class T> class TypedArray {
  std::vector<T> own_; T* data_ = nullptr; std::size_t length_ = 0;
 public:
  using value_type = T;
  TypedArray() = default;
  explicit TypedArray(std::size_t n) : own_(n, T{0}), data_(own_.data()), length_(n) {}
  static TypedArray over(T* data, std::size_t n) { TypedArray view; view.data_ = data; view.length_ = n; return view; }
  TypedArray(const TypedArray& other) : own_(other.data_, other.data_ + other.length_), data_(own_.data()), length_(other.length_) {}
  TypedArray& operator=(const TypedArray& other) { if (this != &other) { own_.assign(other.data_, other.data_ + other.length_); data_ = own_.data(); length_ = other.length_; } return *this; }
  TypedArray(TypedArray&& other) noexcept : own_(std::move(other.own_)), data_(other.data_), length_(other.length_) { other.data_ = nullptr; other.length_ = 0; }
  TypedArray& operator=(TypedArray&& other) noexcept { own_ = std::move(other.own_); data_ = other.data_; length_ = other.length_; other.data_ = nullptr; other.length_ = 0; return *this; }
  std::size_t size() const { return length_; }
  T* data() const { return data_; }
  T& at(std::size_t i) { if (i >= length_) bytes_detail::fail("RangeError: índice de typed array fuera de rango"); return data_[i]; }
  const T& at(std::size_t i) const { if (i >= length_) bytes_detail::fail("RangeError: índice de typed array fuera de rango"); return data_[i]; }
  bool operator==(const TypedArray& other) const { return this == &other; }
};

class DataView {
  std::uint8_t* data_ = nullptr; std::size_t length_ = 0;
 public:
  DataView(std::uint8_t* data, std::size_t n) : data_(data), length_(n) {}
  DataView(DataView&&) noexcept = default;
  DataView& operator=(DataView&&) noexcept = default;
  DataView(const DataView&) = delete;
  DataView& operator=(const DataView&) = delete;
  std::size_t size() const { return length_; }
  template <class T> T get(double offset, bool little) const {
    const std::size_t at = bytes_detail::count(offset, "offset");
    if (at > length_ || length_ - at < sizeof(T)) bytes_detail::fail("RangeError: DataView fuera de rango");
    std::uint8_t raw[sizeof(T)];
    for (std::size_t k = 0; k < sizeof(T); k++) raw[k] = data_[at + (little ? k : sizeof(T) - 1 - k)];
    T value; std::memcpy(&value, raw, sizeof(T)); return value;  // el host es little-endian
  }
  template <class T> void set(double offset, T value, bool little) {
    const std::size_t at = bytes_detail::count(offset, "offset");
    if (at > length_ || length_ - at < sizeof(T)) bytes_detail::fail("RangeError: DataView fuera de rango");
    std::uint8_t raw[sizeof(T)]; std::memcpy(raw, &value, sizeof(T));
    for (std::size_t k = 0; k < sizeof(T); k++) data_[at + (little ? k : sizeof(T) - 1 - k)] = raw[k];
  }
  bool operator==(const DataView& other) const { return this == &other; }
};

// Operaciones que emite el compilador: ets::bytes::NOMBRE<R>(argumentos), con R
// el tipo C++ del resultado.
namespace bytes {
template <class R> R construct(double n) {
  if constexpr (std::is_same_v<R, ArrayBuffer>) return ArrayBuffer(bytes_detail::count(n, "tamaño de ArrayBuffer"));
  else return R(bytes_detail::count(n, "tamaño de typed array"));
}
template <class R> R construct(const std::vector<double>& values) {
  R out(values.size());
  for (std::size_t k = 0; k < values.size(); k++) out.at(k) = bytes_detail::to_element<typename R::value_type>(values[k]);
  return out;
}
template <class R> R view(const ArrayBuffer& source, double offset = 0) {
  ArrayBuffer& buffer = const_cast<ArrayBuffer&>(source);  // constRef: el checker impide escribir
  const std::size_t at = bytes_detail::count(offset, "byteOffset");
  if (at > buffer.bytes.size()) bytes_detail::fail("RangeError: byteOffset fuera del ArrayBuffer");
  if constexpr (std::is_same_v<R, DataView>) return DataView(buffer.bytes.data() + at, buffer.bytes.size() - at);
  else {
    using T = typename R::value_type;
    if (at % sizeof(T) != 0 || (buffer.bytes.size() - at) % sizeof(T) != 0) bytes_detail::fail("RangeError: el buffer no está alineado al tamaño del elemento");
    return R::over(reinterpret_cast<T*>(buffer.bytes.data() + at), (buffer.bytes.size() - at) / sizeof(T));
  }
}
template <class R> R view(const ArrayBuffer& source, double offset, double length) {
  ArrayBuffer& buffer = const_cast<ArrayBuffer&>(source);
  const std::size_t at = bytes_detail::count(offset, "byteOffset"); const std::size_t n = bytes_detail::count(length, "length");
  if constexpr (std::is_same_v<R, DataView>) {
    if (at > buffer.bytes.size() || buffer.bytes.size() - at < n) bytes_detail::fail("RangeError: DataView fuera del ArrayBuffer");
    return DataView(buffer.bytes.data() + at, n);
  } else {
    using T = typename R::value_type;
    if (at % sizeof(T) != 0) bytes_detail::fail("RangeError: byteOffset no alineado al tamaño del elemento");
    if (at > buffer.bytes.size() || (buffer.bytes.size() - at) / sizeof(T) < n) bytes_detail::fail("RangeError: la vista no cabe en el ArrayBuffer");
    return R::over(reinterpret_cast<T*>(buffer.bytes.data() + at), n);
  }
}
template <class R, class T> R length(const TypedArray<T>& a) { return static_cast<R>(a.size()); }
template <class R, class T> R byteLength(const TypedArray<T>& a) { return static_cast<R>(a.size() * sizeof(T)); }
template <class R> R byteLength(const ArrayBuffer& b) { return static_cast<R>(b.bytes.size()); }
template <class R> R byteLength(const DataView& d) { return static_cast<R>(d.size()); }
template <class R> R slice(const ArrayBuffer& b, double begin, double end) {
  const std::size_t from = bytes_detail::relative(begin, b.bytes.size()), to = bytes_detail::relative(end, b.bytes.size());
  ArrayBuffer out(to > from ? to - from : 0); if (to > from) std::memcpy(out.bytes.data(), b.bytes.data() + from, to - from); return out;
}
template <class R> R slice(const ArrayBuffer& b, double begin = 0) { return slice<R>(b, begin, double(b.bytes.size())); }
template <class R, class T> R slice(const TypedArray<T>& a, double begin, double end) {
  const std::size_t from = bytes_detail::relative(begin, a.size()), to = bytes_detail::relative(end, a.size());
  TypedArray<T> out(to > from ? to - from : 0); for (std::size_t k = from; k < to; k++) out.at(k - from) = a.at(k); return out;
}
template <class R, class T> R slice(const TypedArray<T>& a, double begin = 0) { return slice<R>(a, begin, double(a.size())); }
template <class R, class T> R fill(TypedArray<T>& a, double value, double begin, double end) {
  const T v = bytes_detail::to_element<T>(value);
  for (std::size_t k = bytes_detail::relative(begin, a.size()), to = bytes_detail::relative(end, a.size()); k < to; k++) a.at(k) = v;
}
template <class R, class T> R fill(TypedArray<T>& a, double value, double begin = 0) { return fill<R>(a, value, begin, double(a.size())); }
template <class R, class T> R set(TypedArray<T>& a, const TypedArray<T>& source, double offset = 0) {
  const std::size_t at = bytes_detail::count(offset, "offset");
  if (at > a.size() || a.size() - at < source.size()) bytes_detail::fail("RangeError: set fuera del typed array");
  if (source.size() > 0) std::memmove(a.data() + at, source.data(), source.size() * sizeof(T));
}
template <class R, class T> R set(TypedArray<T>& a, const std::vector<double>& source, double offset = 0) {
  const std::size_t at = bytes_detail::count(offset, "offset");
  if (at > a.size() || a.size() - at < source.size()) bytes_detail::fail("RangeError: set fuera del typed array");
  for (std::size_t k = 0; k < source.size(); k++) a.at(at + k) = bytes_detail::to_element<T>(source[k]);
}
template <class R, class T> R indexOf(const TypedArray<T>& a, double value) {
  for (std::size_t k = 0; k < a.size(); k++) if (double(a.at(k)) == value) return static_cast<R>(k);
  return static_cast<R>(-1);
}
template <class R, class T> R includes(const TypedArray<T>& a, double value) { return indexOf<double>(a, value) >= 0; }
template <class R, class T> R join(const TypedArray<T>& a, const std::string& separator = ",") {
  std::string out;
  for (std::size_t k = 0; k < a.size(); k++) { if (k > 0) out += separator; out += js_number(double(a.at(k))); }
  return out;
}
template <class R, class T> R toString(const TypedArray<T>& a) { return join<R>(a, ","); }
#define ETS_DATAVIEW_ACCESS(NAME, TYPE)                                                                           \
  template <class R> R get##NAME(const DataView& d, double offset, bool little = false) { return static_cast<R>(d.get<TYPE>(offset, little)); } \
  template <class R> R set##NAME(DataView& d, double offset, double value, bool little = false) { d.set<TYPE>(offset, bytes_detail::to_element<TYPE>(value), little); }
ETS_DATAVIEW_ACCESS(Int8, std::int8_t)
ETS_DATAVIEW_ACCESS(Uint8, std::uint8_t)
ETS_DATAVIEW_ACCESS(Int16, std::int16_t)
ETS_DATAVIEW_ACCESS(Uint16, std::uint16_t)
ETS_DATAVIEW_ACCESS(Int32, std::int32_t)
ETS_DATAVIEW_ACCESS(Uint32, std::uint32_t)
ETS_DATAVIEW_ACCESS(Float32, float)
ETS_DATAVIEW_ACCESS(Float64, double)
#undef ETS_DATAVIEW_ACCESS
}  // namespace bytes
}  // namespace ets
