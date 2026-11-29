#pragma once
// #239: WeakMap<K, V> y WeakSet<K> sobre rc<K> (std::shared_ptr<K>).
//
// Las claves se guardan como std::weak_ptr: la colección no mantiene vivo el
// objeto. No hay GC, así que las entradas de objetos ya liberados se limpian de
// forma perezosa, en cada operación. Como en JavaScript, no se pueden recorrer
// ni tienen size.
#include <cstddef>
#include <memory>
#include <utility>
#include <vector>
#include "ets_optional.hpp"

namespace ets {

namespace weak_detail {
template <class K, class Entry> void purge(std::vector<Entry>& entries) {
  std::size_t kept = 0;
  for (std::size_t at = 0; at < entries.size(); at++) if (!entries[at].key.expired()) { if (kept != at) entries[kept] = std::move(entries[at]); kept++; }
  entries.resize(kept);
}
template <class K, class Entry> Entry* find(std::vector<Entry>& entries, const std::shared_ptr<K>& key) {
  purge<K>(entries);
  for (auto& entry : entries) if (!entry.key.owner_before(key) && !key.owner_before(entry.key)) return &entry;
  return nullptr;
}
}  // namespace weak_detail

template <class K, class V> class WeakMap {
 public:
  struct Entry { std::weak_ptr<K> key; V value; };
  std::vector<Entry> entries;
  bool operator==(const WeakMap& other) const { return this == &other; }
};

template <class K> class WeakSet {
 public:
  struct Entry { std::weak_ptr<K> key; };
  std::vector<Entry> entries;
  bool operator==(const WeakSet& other) const { return this == &other; }
};

// Operaciones que emite el compilador: ets::weakcoll::NOMBRE<R>(argumentos).
namespace weakcoll {
template <class R> R construct() { return R{}; }
template <class R, class K, class V> R set(WeakMap<K, V>& map, const std::shared_ptr<K>& key, const V& value) {
  if (auto* found = weak_detail::find<K>(map.entries, key)) found->value = value;
  else map.entries.push_back({key, value});
}
template <class R, class K, class V> R get(const WeakMap<K, V>& map, const std::shared_ptr<K>& key) {
  for (const auto& entry : map.entries) if (!entry.key.expired() && !entry.key.owner_before(key) && !key.owner_before(entry.key)) return R::some(entry.value);
  return R::none();
}
template <class R, class K, class V> R has(const WeakMap<K, V>& map, const std::shared_ptr<K>& key) {
  for (const auto& entry : map.entries) if (!entry.key.expired() && !entry.key.owner_before(key) && !key.owner_before(entry.key)) return true;
  return false;
}
template <class R, class K, class V> R remove(WeakMap<K, V>& map, const std::shared_ptr<K>& key) {
  auto* found = weak_detail::find<K>(map.entries, key); if (!found) return false;
  map.entries.erase(map.entries.begin() + (found - map.entries.data())); return true;
}
template <class R, class K> R add(WeakSet<K>& set, const std::shared_ptr<K>& key) {
  if (!weak_detail::find<K>(set.entries, key)) set.entries.push_back({key});
}
template <class R, class K> R has(const WeakSet<K>& set, const std::shared_ptr<K>& key) {
  for (const auto& entry : set.entries) if (!entry.key.expired() && !entry.key.owner_before(key) && !key.owner_before(entry.key)) return true;
  return false;
}
template <class R, class K> R remove(WeakSet<K>& set, const std::shared_ptr<K>& key) {
  auto* found = weak_detail::find<K>(set.entries, key); if (!found) return false;
  set.entries.erase(set.entries.begin() + (found - set.entries.data())); return true;
}
}  // namespace weakcoll
}  // namespace ets
