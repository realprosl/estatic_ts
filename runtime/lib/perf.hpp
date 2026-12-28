// runtime/lib/perf.hpp — Reloj monotónico de alta resolución para estatic:perf
// y node:perf_hooks. Usa runtime/ets_clock.hpp para evitar incluir <chrono> completo.
#pragma once

#include <cstdint>

#include "runtime/ets_bigint.hpp"
#include "runtime/ets_clock.hpp"

namespace ets_perf_lib {

struct ClockAnchor {
    std::chrono::steady_clock::time_point monotonicStart;
    double epochOriginMs;

    ClockAnchor()
        : monotonicStart(std::chrono::steady_clock::now()),
          epochOriginMs(std::chrono::duration<double, std::milli>(
                            std::chrono::system_clock::now().time_since_epoch())
                            .count()) {}
};

inline const ClockAnchor& anchor() noexcept {
    static const ClockAnchor state;
    return state;
}

inline double timeOrigin() noexcept {
    return anchor().epochOriginMs;
}

inline double nowMs() noexcept {
    const auto elapsed = std::chrono::steady_clock::now() - anchor().monotonicStart;
    return std::chrono::duration<double, std::milli>(elapsed).count();
}

inline ets::BigInt hrtimeNs() {
    const auto ns = std::chrono::duration_cast<std::chrono::nanoseconds>(
                        std::chrono::steady_clock::now().time_since_epoch())
                        .count();
    return ets::BigInt(static_cast<long long>(ns));
}

}  // namespace ets_perf_lib
