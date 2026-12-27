// Verifica tabla hash O(1), soporte de ets::ir::Ref / std::shared_ptr y purga perezosa en lecturas.
#include "runtime/ets_ref.hpp"
#include "runtime/ets_weak.hpp"
#include <cassert>
#include <cstdio>
#include <memory>
#include <vector>

struct Box { int id = 0; };
template<> struct ets::ir::ObjectClass<Box> {
    static constexpr std::uint32_t id = 1;
    static constexpr const char* name = "Box";
};
template<class F> void ets::ir::visit_object(const ets::ir::Ref&, F&&) {}

struct Tracked {
    int* live = nullptr;
    Tracked() = default;
    explicit Tracked(int* counter) : live(counter) { ++(*live); }
    Tracked(const Tracked& other) : live(other.live) { if (live) ++(*live); }
    Tracked(Tracked&& other) noexcept : live(std::exchange(other.live, nullptr)) {}
    Tracked& operator=(const Tracked& other) {
        if (this == &other) return *this;
        if (live) --(*live);
        live = other.live;
        if (live) ++(*live);
        return *this;
    }
    Tracked& operator=(Tracked&& other) noexcept {
        if (this == &other) return *this;
        if (live) --(*live);
        live = std::exchange(other.live, nullptr);
        return *this;
    }
    ~Tracked() { if (live) --(*live); }
};

int main() {
    // 1. ets::ir::Ref: purga bajo cargas de solo lectura.
    {
        int liveValues = 0;
        ets::WeakMap<ets::ir::Ref, Tracked> map;
        {
            std::vector<ets::ir::Ref> keys;
            keys.reserve(1000);
            for (int i = 0; i < 1000; ++i) {
                keys.push_back(ets::ir::Ref::make(Box{i}));
                ets::weakcoll::set<void>(map, keys.back(), Tracked(&liveValues));
            }
            assert(liveValues == 1000);
        }
        // Todas las claves expiraron; solo ejecutamos lecturas (get/has) con una clave nueva.
        assert(liveValues == 1000);
        auto probe = ets::ir::Ref::make(Box{-1});
        for (int i = 0; i < 4000 && liveValues > 0; ++i) {
            const bool found = ets::weakcoll::has<bool>(map, probe);
            assert(!found);
        }
        assert(liveValues == 0);
        assert(map.entries.empty());
    }

    // 2. std::shared_ptr<Box>: purga bajo lecturas + WeakSet.
    {
        int liveValues = 0;
        ets::WeakMap<Box, Tracked> map;
        ets::WeakSet<Box> set;
        {
            std::vector<std::shared_ptr<Box>> keys;
            keys.reserve(500);
            for (int i = 0; i < 500; ++i) {
                keys.push_back(std::make_shared<Box>(Box{i}));
                ets::weakcoll::set<void>(map, keys.back(), Tracked(&liveValues));
                ets::weakcoll::add<void>(set, keys.back());
            }
            assert(liveValues == 500);
        }
        assert(liveValues == 500);
        auto probe = std::make_shared<Box>(Box{-1});
        for (int i = 0; i < 4000 && (liveValues > 0 || !set.entries.empty()); ++i) {
            assert(!ets::weakcoll::get<ets::Optional<Tracked>>(map, probe).isPresent());
            assert(!ets::weakcoll::has<bool>(set, probe));
        }
        assert(liveValues == 0);
        assert(map.entries.empty());
        assert(set.entries.empty());
    }

    // 3. Escala O(1) con 20,000 claves vivas.
    {
        ets::WeakMap<ets::ir::Ref, int> map;
        std::vector<ets::ir::Ref> keys;
        keys.reserve(20000);
        for (int i = 0; i < 20000; ++i) {
            keys.push_back(ets::ir::Ref::make(Box{i}));
            ets::weakcoll::set<void>(map, keys.back(), i * 3);
        }
        for (int i = 0; i < 20000; ++i) {
            auto got = ets::weakcoll::get<ets::Optional<int>>(map, keys[i]);
            assert(got.isPresent() && got.value() == i * 3);
        }
        for (int i = 0; i < 20000; ++i) {
            assert(ets::weakcoll::remove<bool>(map, keys[i]));
        }
        assert(map.entries.empty());
    }

    std::puts("weak-purge: OK");
    return 0;
}
