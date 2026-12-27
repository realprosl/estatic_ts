#pragma once
// #239: WeakMap<K, V> y WeakSet<K> sobre rc<K> (std::shared_ptr<K>) y sobre
// objetos por referencia (--ref-objects / --node: ets::ir::Ref, Rc, Fn).
//
// Las claves se guardan como referencias débiles (std::weak_ptr o ets::ir::Weak):
// la colección no mantiene vivo el objeto. Tabla hash O(1) indexada por la
// identidad del bloque de control, con purga perezosa e incremental en lecturas
// y escrituras para no retener valores V tras expirar sus claves.
#include <array>
#include <cstddef>
#include <memory>
#include <type_traits>
#include <unordered_map>
#include <utility>
#include "ets_optional.hpp"

namespace ets {
namespace ir { template <class R> class Weak; }

namespace weak_detail {

template <class K>
concept IrWeakHandle = requires(const K& key) {
  { key.get() } -> std::convertible_to<const void*>;
  key.head;
};

template <class K>
struct KeyTraits {
  using Strong = std::shared_ptr<K>;
  using Weak = std::weak_ptr<K>;
  static const void* identity(const Strong& key) noexcept { return static_cast<const void*>(key.get()); }
  static bool expired(const Weak& weak) noexcept { return weak.expired(); }
  static bool matches(const Weak& weak, const Strong& key) noexcept {
    return !weak.expired() && !weak.owner_before(key) && !key.owner_before(weak);
  }
};

template <IrWeakHandle K>
struct KeyTraits<K> {
  using Strong = K;
  using Weak = ets::ir::Weak<K>;
  static const void* identity(const Strong& key) noexcept { return key.get(); }
  static bool expired(const Weak& weak) noexcept { return weak.expired(); }
  static bool matches(const Weak& weak, const Strong& key) noexcept { return !weak.expired() && weak.holds(key); }
};

template <class K, class Table>
void sweepStep(Table& table, std::size_t& cursor) {
  if (table.empty()) return;
  const std::size_t buckets = table.bucket_count();
  if (buckets == 0) return;
  std::array<const void*, 4> dead{};
  std::size_t count = 0;
  for (std::size_t probe = 0; probe < 2 && count < dead.size(); ++probe) {
    const std::size_t bucket = cursor % buckets;
    cursor = bucket + 1;
    for (auto it = table.begin(bucket), end = table.end(bucket); it != end && count < dead.size(); ++it) {
      if (KeyTraits<K>::expired(it->second.key)) dead[count++] = it->first;
    }
  }
  for (std::size_t i = 0; i < count; ++i) table.erase(dead[i]);
}

}  // namespace weak_detail

template <class K, class V>
class WeakMap {
 public:
  using Traits = weak_detail::KeyTraits<K>;
  struct Entry { typename Traits::Weak key; V value; };
  mutable std::unordered_map<const void*, Entry> entries;
  mutable std::size_t sweepCursor = 0;
  void sweepStep() const { weak_detail::sweepStep<K>(entries, sweepCursor); }
  bool operator==(const WeakMap& other) const { return this == &other; }
};

template <class K>
class WeakSet {
 public:
  using Traits = weak_detail::KeyTraits<K>;
  struct Entry { typename Traits::Weak key; };
  mutable std::unordered_map<const void*, Entry> entries;
  mutable std::size_t sweepCursor = 0;
  void sweepStep() const { weak_detail::sweepStep<K>(entries, sweepCursor); }
  bool operator==(const WeakSet& other) const { return this == &other; }
};

// Operaciones que emite el compilador: ets::weakcoll::NOMBRE<R>(argumentos).
namespace weakcoll {

template <class R>
R construct() {
  if constexpr (requires { R::shared_body; }) return R::make(typename R::element_type{});
  else return R{};
}

template <class R, class K, class V>
R set(WeakMap<K, V>& map, const typename WeakMap<K, V>::Traits::Strong& key, const V& value) {
  using Traits = typename WeakMap<K, V>::Traits;
  map.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return;
  map.entries.insert_or_assign(id, typename WeakMap<K, V>::Entry{typename Traits::Weak(key), value});
}

template <class R, class K, class V>
R get(const WeakMap<K, V>& map, const typename WeakMap<K, V>::Traits::Strong& key) {
  using Traits = typename WeakMap<K, V>::Traits;
  map.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return R::none();
  const auto it = map.entries.find(id);
  if (it == map.entries.end()) return R::none();
  if (!Traits::matches(it->second.key, key)) {
    if (Traits::expired(it->second.key)) map.entries.erase(it);
    return R::none();
  }
  if constexpr (std::is_same_v<R, V>) return it->second.value;
  else return R::some(it->second.value);
}

template <class R, class K, class V>
R has(const WeakMap<K, V>& map, const typename WeakMap<K, V>::Traits::Strong& key) {
  using Traits = typename WeakMap<K, V>::Traits;
  map.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return false;
  const auto it = map.entries.find(id);
  if (it == map.entries.end()) return false;
  if (!Traits::matches(it->second.key, key)) {
    if (Traits::expired(it->second.key)) map.entries.erase(it);
    return false;
  }
  return true;
}

template <class R, class K, class V>
R remove(WeakMap<K, V>& map, const typename WeakMap<K, V>::Traits::Strong& key) {
  using Traits = typename WeakMap<K, V>::Traits;
  map.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return false;
  const auto it = map.entries.find(id);
  if (it == map.entries.end()) return false;
  const bool matched = Traits::matches(it->second.key, key);
  if (matched || Traits::expired(it->second.key)) map.entries.erase(it);
  return matched;
}

template <class R, class K>
R add(WeakSet<K>& set, const typename WeakSet<K>::Traits::Strong& key) {
  using Traits = typename WeakSet<K>::Traits;
  set.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return;
  set.entries.insert_or_assign(id, typename WeakSet<K>::Entry{typename Traits::Weak(key)});
}

template <class R, class K>
R has(const WeakSet<K>& set, const typename WeakSet<K>::Traits::Strong& key) {
  using Traits = typename WeakSet<K>::Traits;
  set.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return false;
  const auto it = set.entries.find(id);
  if (it == set.entries.end()) return false;
  if (!Traits::matches(it->second.key, key)) {
    if (Traits::expired(it->second.key)) set.entries.erase(it);
    return false;
  }
  return true;
}

template <class R, class K>
R remove(WeakSet<K>& set, const typename WeakSet<K>::Traits::Strong& key) {
  using Traits = typename WeakSet<K>::Traits;
  set.sweepStep();
  const void* id = Traits::identity(key);
  if (!id) return false;
  const auto it = set.entries.find(id);
  if (it == set.entries.end()) return false;
  const bool matched = Traits::matches(it->second.key, key);
  if (matched || Traits::expired(it->second.key)) set.entries.erase(it);
  return matched;
}

// Sobrecargas cuando el contenedor llega como ets::ir::Rc<WeakMap/WeakSet> temporal.
template <class R, class Holder, class Key, class Value>
requires requires(const Holder& h) { Holder::shared_body; *h; }
R set(const Holder& map, const Key& key, const Value& value) {
  set<void>(*map, key, value);
  if constexpr (!std::is_void_v<R>) return map;
}
template <class R, class Holder, class Key>
requires requires(const Holder& h) { Holder::shared_body; *h; }
R get(const Holder& map, const Key& key) { return get<R>(*map, key); }
template <class R, class Holder, class Key>
requires requires(const Holder& h) { Holder::shared_body; *h; }
R has(const Holder& coll, const Key& key) { return has<R>(*coll, key); }
template <class R, class Holder, class Key>
requires requires(const Holder& h) { Holder::shared_body; *h; }
R remove(const Holder& coll, const Key& key) { return remove<R>(*coll, key); }
template <class R, class Holder, class Key>
requires requires(const Holder& h) { Holder::shared_body; *h; }
R add(const Holder& set, const Key& key) {
  add<void>(*set, key);
  if constexpr (!std::is_void_v<R>) return set;
}

}  // namespace weakcoll
}  // namespace ets
