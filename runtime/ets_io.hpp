#pragma once

#include "runtime/ets_api.hpp"

// V16: IO básico + console estilo JS + Math + Date. Se incluye siempre
// porque casi todos los programas usan `print` o `console.log` para
// depurar. Si el usuario realmente no quiere este coste, puede usar la
// opción `--minimal` del CLI (en desarrollo).

#include <mutex>
#include <cctype>
#include <charconv>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>
#include <type_traits>
#include <vector>
#include "runtime/ets_core.hpp"

template <typename... Args>
inline void print(const Args&... args) {
    (ets::display(std::cout, args), ...); std::cout << std::endl;
}

// V28: numberToString en el global (sin namespace ets) para que el
// codegen del dialecto lo emita como llamada libre. Vive tambien en
// ets::string_numberToString para uso desde C++.
ETS_API std::string numberToString(double value);

template <typename... Args>
inline void write(const Args&... args) {
    (ets::display(std::cout, args), ...);
    std::cout.flush();
}

template <typename... Args>
inline void printError(const Args&... args) {
    (ets::display(std::cerr, args), ...); std::cerr << std::endl;
}

template <typename... Args>
inline void writeError(const Args&... args) {
    (ets::display(std::cerr, args), ...);
    std::cerr.flush();
}

// API estilo Node (`console.log`, `console.error`, ...).
struct ets_console {
    // Terminal definitions are provided only by ets_terminal.hpp on demand.
    static bool write(const std::string& arg0);
    static bool writeLine(const std::string& arg0);
    static bool flush();
    static bool isTTY();
    static bool supportsAnsi();
    static double columns();
    static double rows();
    static bool color(const std::string& arg0);
    static bool background(const std::string& arg0);
    static bool style(const std::string& arg0);
    static bool reset();
    static bool clear();
    static bool clearLine();
    static bool moveTo(double arg0, double arg1);
    static bool moveBy(double arg0, double arg1);
    static bool hideCursor();
    static bool showCursor();
    // Como Node: los argumentos se separan con un espacio.
    template <typename... Args>
    static void spaced(std::ostream& out, const Args&... args) {
        // Una línea no se mezcla con la de otro hilo (workers, #445).
        static std::recursive_mutex lines; std::lock_guard line(lines);
        bool first = true;
        ((out << (first ? "" : " "), ets::display(out, args), first = false), ...);
        out << std::endl;
    }
    template <typename... Args>
    static void log(const Args&... args) { spaced(std::cout, args...); }
    template <typename... Args>
    static void info(const Args&... args) { spaced(std::cout, args...); }
    template <typename... Args>
    static void debug(const Args&... args) { spaced(std::cout, args...); }
    template <typename... Args>
    static void trace(const Args&... args) { spaced(std::cout, args...); }
    template <typename... Args>
    static void warn(const Args&... args) { spaced(std::cerr, args...); }
    template <typename... Args>
    static void error(const Args&... args) { spaced(std::cerr, args...); }
};

inline ets_console console{};

// `Math` (Bloque E): operaciones numéricas básicas sobre `double` que
// envuelven `<cmath>` con una API ergonómica estilo TypeScript.
struct ets_math {
    static double floor(const double value) noexcept { return std::floor(value); }
    static double ceil(const double value) noexcept { return std::ceil(value); }
    static double round(const double value) noexcept { return std::round(value); }
    static double abs(const double value) noexcept { return std::fabs(value); }
    static double sqrt(const double value) noexcept { return std::sqrt(value); }
    static double pow(const double base, const double exponent) noexcept { return std::pow(base, exponent); }
    // Como en JavaScript: NaN si alguno lo es, y -0 es menor que 0.
    static double min(const double left, const double right) noexcept { return left < right || left != left || (left == right && std::signbit(left)) ? left : right; }
    static double max(const double left, const double right) noexcept { return left > right || left != left || (left == right && std::signbit(right)) ? left : right; }
    // Cualquier número de argumentos, y listas (Math.max(0, ...xs)); sin ninguno, -Infinity e Infinity.
    template <typename... Values> static double min(const Values&... values) { double result = std::numeric_limits<double>::infinity(); (each(values, [&](double value) { result = min(result, value); }), ...); return result; }
    template <typename... Values> static double max(const Values&... values) { double result = -std::numeric_limits<double>::infinity(); (each(values, [&](double value) { result = max(result, value); }), ...); return result; }
    template <typename T, typename F> static void each(const T& value, F&& take) {
        if constexpr (std::is_arithmetic_v<T>) take(static_cast<double>(value));
        else for (const auto& item : value) take(static_cast<double>(item));
    }
    // V30.22.2: `random()` devuelve un double en [0, 1). Usa el Mersenne
    // Twister via <random> para mejor calidad que `std::rand()`.
    static double random() noexcept;  // en ets_io.cpp (<random> fuera de la cabecera, #377)
};

// V30.22.2: constantes matematicas como funciones (`PI()` y `E()` devuelven
// el valor). El dialecto no tiene propiedades estaticas no-funcion, asi
// que se modelan como funciones que devuelven el valor constante. El
// codegen se encarga de emitir `Math.PI` → `ets::math_pi()` automaticamente.
namespace ets_math_consts {
    ETS_API double math_pi() noexcept;
    ETS_API double math_e() noexcept;
}
namespace ets {
    ETS_API double math_pi() noexcept;
    ETS_API double math_e() noexcept;
}

inline ets_math Math{};

// `Date` (Bloque E): API mínima estilo JavaScript para tiempo.
struct ets_date {
    static double now() noexcept;  // en ets_io.cpp (<chrono> fuera de la cabecera, #377)
    static double utc(const double year, const double month, const double day) noexcept;
};

inline ets_date Date{};

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_io.cpp"
#endif
