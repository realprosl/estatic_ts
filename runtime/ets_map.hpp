// Map<K, V> y Set<T> de JavaScript: se recorren en orden de inserción.
// Las entradas viven en un vector (con huecos al borrar) y un índice hash da
// get/set/has/delete en O(1). Los huecos se compactan cuando son muchos o al
// recorrer por posición.
#pragma once
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <functional>
#include <iterator>
#include <type_traits>
#include <optional>
#include <tuple>
#include <unordered_map>
#include <utility>
#include <vector>

namespace ets {

// Vista de las entradas vivas (sin huecos) para recorrerlas con for.
template <typename Entry>
class LiveEntries {
    const std::vector<std::optional<Entry>>* entries_;
public:
    explicit LiveEntries(const std::vector<std::optional<Entry>>& entries) : entries_(&entries) {}
    class iterator {
        const std::vector<std::optional<Entry>>* entries_; std::size_t at_;
        void skip() { while (at_ < entries_->size() && !(*entries_)[at_]) ++at_; }
    public:
        using iterator_category = std::forward_iterator_tag;
        using value_type = Entry; using difference_type = std::ptrdiff_t;
        using pointer = const Entry*; using reference = const Entry&;
        iterator(const std::vector<std::optional<Entry>>* entries, std::size_t at) : entries_(entries), at_(at) { skip(); }
        reference operator*() const { return *(*entries_)[at_]; }
        pointer operator->() const { return &*(*entries_)[at_]; }
        iterator& operator++() { ++at_; skip(); return *this; }
        iterator operator++(int) { iterator copy = *this; ++*this; return copy; }
        bool operator==(const iterator& other) const { return at_ == other.at_; }
        bool operator!=(const iterator& other) const { return at_ != other.at_; }
    };
    iterator begin() const { return iterator(entries_, 0); }
    iterator end() const { return iterator(entries_, entries_->size()); }
};

// El índice es una tabla de direccionamiento abierto (sondeo lineal) que solo
// guarda la posición de cada entrada y 32 bits de su hash: la clave vive una
// única vez, en entries_, e insertar no reserva memoria por clave (#460).
// Igualdad y hash de claves como SameValueZero de JavaScript (#470): NaN es igual a NaN y -0 a +0.
// Para el resto de tipos son std::equal_to y std::hash.
template <typename Key>
inline bool sameKey(const Key& a, const Key& b) {
    if constexpr (std::is_floating_point_v<Key>) return a == b || (std::isnan(a) && std::isnan(b));
    else return std::equal_to<Key>{}(a, b);
}
template <typename Key>
inline std::size_t keyHash(const Key& value) {
    if constexpr (std::is_floating_point_v<Key>) {
        if (std::isnan(value)) return 0x7ff8;
        return std::hash<Key>{}(value == 0 ? Key(0) : value);
    } else return std::hash<Key>{}(value);
}
template <typename Key, typename Entry>
class OrderedTable {
    struct Bucket { std::uint32_t at; std::uint32_t hash; };
    static constexpr std::uint32_t vacant = UINT32_MAX;
    std::vector<Bucket> index_;  // vacío o de tamaño potencia de dos

    // std::hash de un entero es la identidad: se mezcla antes de usarlo.
    static std::uint32_t hashOf(const Key& value) {
        return static_cast<std::uint32_t>((static_cast<std::uint64_t>(keyHash<Key>(value)) * 0x9E3779B97F4A7C15ull) >> 32);
    }
    // Hueco del índice que ocupa `value` o, si no está, el libre donde iría.
    // Requiere index_ no vacío (siempre queda algún hueco libre).
    std::size_t probe(const Key& value, std::uint32_t hash) const {
        const std::size_t mask = index_.size() - 1;
        std::size_t slot = hash & mask;
        while (index_[slot].at != vacant) {
            if (index_[slot].hash == hash && sameKey<Key>(key(*entries_[index_[slot].at]), value)) break;
            slot = (slot + 1) & mask;
        }
        return slot;
    }
    void place(Bucket bucket) {
        const std::size_t mask = index_.size() - 1;
        std::size_t slot = bucket.hash & mask;
        while (index_[slot].at != vacant) slot = (slot + 1) & mask;
        index_[slot] = bucket;
    }
    void grow() {
        std::vector<Bucket> previous(index_.empty() ? 8 : index_.size() * 2, Bucket{vacant, 0});
        previous.swap(index_);
        for (const Bucket& bucket : previous) if (bucket.at != vacant) place(bucket);
    }
    // Libera un hueco adelantando los que le siguen (sin lápidas).
    void vacate(std::size_t slot) {
        const std::size_t mask = index_.size() - 1;
        for (std::size_t next = (slot + 1) & mask; index_[next].at != vacant; next = (next + 1) & mask) {
            if (((next - index_[next].hash) & mask) >= ((next - slot) & mask)) { index_[slot] = index_[next]; slot = next; }
        }
        index_[slot].at = vacant;
    }
protected:
    std::vector<std::optional<Entry>> entries_;
    std::size_t holes_ = 0;
    std::size_t firstLive_ = 0;
    // Recorridos en curso (forEach): mientras haya alguno, las entradas no cambian de posición.
    struct Visits {
        std::uint32_t count = 0;
        std::uint32_t clears = 0;
        Visits() = default;
        Visits(const Visits&) {}  // una copia no está siendo recorrida
        Visits& operator=(const Visits&) { return *this; }
    };
    mutable Visits visiting_;
    // El callback puede añadir o borrar entradas por otra referencia: se va por posición y las
    // nuevas también se visitan, como en JavaScript.
    template <typename F> void visit(F&& fn) const {
        struct Guard { std::uint32_t& count; explicit Guard(std::uint32_t& c) : count(c) { ++count; } ~Guard() { --count; } } guard(visiting_.count);
        for (std::size_t at = 0; at < entries_.size(); ++at) if (entries_[at]) fn(*entries_[at]);
    }
    static const Key& key(const Entry& entry) {
        if constexpr (std::is_same_v<Key, Entry>) return entry; else return entry.first;
    }
    // Entrada viva con esa clave, o nullptr.
    const Entry* lookup(const Key& value) const {
        if (index_.empty()) return nullptr;
        const std::uint32_t at = index_[probe(value, hashOf(value))].at;
        return at == vacant ? nullptr : &*entries_[at];
    }
    Entry* lookup(const Key& value) { return const_cast<Entry*>(std::as_const(*this).lookup(value)); }
    // Si la clave no está, añade al final la entrada que construye `make` y
    // devuelve nullptr; si está, devuelve la existente sin llamar a `make`.
    template <typename Make>
    Entry* findOrAppend(const Key& value, Make&& make) {
        const std::uint32_t hash = hashOf(value);
        std::size_t slot = 0;
        if (!index_.empty()) {
            slot = probe(value, hash);
            if (index_[slot].at != vacant) return &*entries_[index_[slot].at];
        }
        if (entries_.size() >= vacant) std::abort();
        const Bucket bucket{static_cast<std::uint32_t>(entries_.size()), hash};
        // Ocupación máxima del índice: 3/4.
        const bool full = (size() + 1) * 4 > index_.size() * 3;
        entries_.emplace_back(make());
        if (full) { grow(); place(bucket); } else index_[slot] = bucket;
        return nullptr;
    }
    void compact() {
        if (holes_ == 0 || visiting_.count > 0) return;
        std::vector<std::optional<Entry>> next;
        next.reserve(size());
        // moved[viejo] = posición nueva: el índice se corrige sin rehacer hashes.
        std::vector<std::uint32_t> moved(entries_.size(), vacant);
        for (std::size_t at = 0; at < entries_.size(); ++at) if (entries_[at]) {
            moved[at] = static_cast<std::uint32_t>(next.size()); next.push_back(std::move(entries_[at]));
        }
        entries_ = std::move(next);
        for (Bucket& bucket : index_) if (bucket.at != vacant) bucket.at = moved[bucket.at];
        holes_ = 0;
        firstLive_ = 0;
    }
    bool erase(const Key& value) {
        if (index_.empty()) return false;
        const std::size_t slot = probe(value, hashOf(value));
        const std::uint32_t at = index_[slot].at;
        if (at == vacant) return false;
        vacate(slot);
        entries_[at].reset();  // al final: `value` puede ser la propia clave
        ++holes_;
        if (at == firstLive_) {
            while (firstLive_ < entries_.size() && !entries_[firstLive_]) ++firstLive_;
        }
        if (holes_ > 32 && holes_ * 2 > entries_.size()) compact();
        return true;
    }
public:
    OrderedTable() = default;
    OrderedTable(const OrderedTable&) = default;
    OrderedTable& operator=(const OrderedTable&) = default;
    // El origen de un movimiento queda vacío y utilizable.
    OrderedTable(OrderedTable&& other) noexcept
        : index_(std::move(other.index_)), entries_(std::move(other.entries_)), holes_(std::exchange(other.holes_, 0)), firstLive_(std::exchange(other.firstLive_, 0)) {
        other.index_.clear(); other.entries_.clear();
    }
    OrderedTable& operator=(OrderedTable&& other) noexcept {
        if (this != &other) {
            index_ = std::move(other.index_); entries_ = std::move(other.entries_); holes_ = std::exchange(other.holes_, 0); firstLive_ = std::exchange(other.firstLive_, 0);
            other.index_.clear(); other.entries_.clear();
        }
        return *this;
    }
    bool has(const Key& value) const { return lookup(value) != nullptr; }
    bool removeKey(const Key& value) { return erase(value); }
    std::size_t size() const { return entries_.size() - holes_; }
    void clear() { entries_.clear(); index_.clear(); holes_ = 0; firstLive_ = 0; ++visiting_.clears; }
    std::uint32_t clears() const { return visiting_.clears; }
    LiveEntries<Entry> data() const { return LiveEntries<Entry>(entries_); }
    // Recorrido por hueco (--ref-objects): mientras hay uno, las entradas no cambian de sitio.
    void pin() const { ++visiting_.count; }
    void unpin() const { --visiting_.count; }
    bool seek(std::size_t& at) const { while (at < entries_.size() && !entries_[at]) ++at; return at < entries_.size(); }
    const Entry& slot(std::size_t at) const { return *entries_[at]; }
    // La primera entrada viva, o nullptr. No compacta: m.keys().next() y borrarla sigue siendo O(1) amortizado.
    const Entry* firstEntry() const {
        for (std::size_t at = firstLive_; at < entries_.size(); ++at) if (entries_[at]) return &*entries_[at];
        return nullptr;
    }
    // Entrada viva número `position` (para for...of por posición).
    const Entry& entryAt(std::size_t position) const {
        const_cast<OrderedTable*>(this)->compact();
        if (holes_ == 0) return *entries_[position];
        std::size_t at = 0;  // dentro de un forEach del mismo Map no se compacta
        while (!entries_[at] || position-- > 0) ++at;
        return *entries_[at];
    }
};

template <typename K, typename V>
class Map : public OrderedTable<K, std::pair<K, V>> {
    using Base = OrderedTable<K, std::pair<K, V>>;
public:
    Map() = default;
    std::optional<V> get(const K& key) const {
        const auto* entry = this->lookup(key);
        if (entry == nullptr) return std::nullopt;
        return entry->second;
    }
    // set devuelve el propio Map, como en JavaScript (m.set(a, 1).set(b, 2)).
    Map& set(const K& key, V value) {
        auto* entry = this->findOrAppend(key, [&] { return std::pair<K, V>(key, std::move(value)); });
        if (entry != nullptr) entry->second = std::move(value);
        return *this;
    }
    // new Map(entradas): cualquier secuencia de pares/tuplas clave-valor.
    template <typename Source>
    static Map from(const Source& source) {
        Map result;
        for (const auto& entry : source) result.set(std::get<0>(entry), std::get<1>(entry));
        return result;
    }
    // Un Record escrito como { … }: igual que un Map, pero se imprime como un objeto.
    bool record = false;
    template <typename Source> static Map object(const Source& source) { Map result = from(source); result.record = true; return result; }
    std::vector<K> keys() const { std::vector<K> out; out.reserve(this->size()); for (const auto& e : this->data()) out.push_back(e.first); return out; }
    std::vector<V> values() const { std::vector<V> out; out.reserve(this->size()); for (const auto& e : this->data()) out.push_back(e.second); return out; }
    std::vector<std::tuple<K, V>> entries() const { std::vector<std::tuple<K, V>> out; out.reserve(this->size()); for (const auto& e : this->data()) out.emplace_back(e.first, e.second); return out; }
    template <typename F>
    void forEach(F&& fn) const {
        this->visit([&](const std::pair<K, V>& entry) {
            if constexpr (std::is_invocable_v<F&, const V&, const K&>) fn(entry.second, entry.first);
            else if constexpr (std::is_invocable_v<F&, const V&>) fn(entry.second);
            else fn();
        });
    }
};

template <typename T>
class Set : public OrderedTable<T, T> {
public:
    Set() = default;
    // Devuelve si se insertó: el código que genera la semilla lo guarda como boolean.
    bool add(const T& value) {
        return this->findOrAppend(value, [&]() -> const T& { return value; }) == nullptr;
    }
    // new Set(valores): cualquier secuencia.
    template <typename Source>
    static Set from(const Source& source) { Set result; for (const auto& value : source) result.add(value); return result; }
    std::vector<T> keys() const { return values(); }
    std::vector<T> values() const { std::vector<T> out; out.reserve(this->size()); for (const auto& e : this->data()) out.push_back(e); return out; }
    std::vector<std::tuple<T, T>> entries() const { std::vector<std::tuple<T, T>> out; out.reserve(this->size()); for (const auto& e : this->data()) out.emplace_back(e, e); return out; }
    template <typename F>
    void forEach(F&& fn) const {
        this->visit([&](const T& entry) {
            if constexpr (std::is_invocable_v<F&, const T&, const T&>) fn(entry, entry);
            else if constexpr (std::is_invocable_v<F&, const T&>) fn(entry);
            else fn();
        });
    }
};

} // namespace ets
