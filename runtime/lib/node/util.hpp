// node/util.ts: inspect y format, con el texto de console.log.
#pragma once
#include <cmath>
#include <cstdlib>
#include "runtime/lib/node/value.hpp"

namespace ets_node {

template <typename T> std::string utilInspect(const T& value) { return inspect_text(value); }
template <typename T> bool utilEqual(const T& a, const T& b) { return same_deep(value_of(a), value_of(b), true); }
template <typename T> std::string formatNumber(const T& value, char kind) {
    const Value seen = value_of(value); double number = std::nan("");
    if (seen.kind == Value::Number) number = seen.number;
    else if (seen.kind == Value::Boolean && kind == 'd') number = seen.boolean ? 1 : 0;
    else if (seen.kind == Value::String) { const char* start = seen.text.c_str(); char* end = nullptr; number = std::strtod(start, &end); while (*end == ' ') ++end; if (end == start || (kind == 'd' && *end != 0)) number = std::nan(""); }
    if (kind == 'i' && std::isfinite(number)) number = std::trunc(number);
    return ets::js_number(number);
}
// util.format(texto, ...valores): %s, %d, %i, %f, %j, %o, %O y %%; los valores que sobran van detrás.
template <typename... A> std::string formatText(const std::string& text, const A&... values) {
    std::string out; std::size_t at = 0;
    const auto plain = [&] { while (at < text.size()) { if (text[at] == '%' && at + 1 < text.size() && text[at + 1] == '%' && sizeof...(A) > 0) { out += '%'; at += 2; } else out += text[at++]; } };
    const auto place = [&](const auto& value) {
        using T = std::remove_cvref_t<decltype(value)>;
        while (at < text.size()) {
            if (text[at] != '%' || at + 1 >= text.size()) { out += text[at++]; continue; }
            const char kind = text[at + 1]; if (kind == '%') { out += '%'; at += 2; continue; }
            if (std::string_view("sdifjoO").find(kind) == std::string_view::npos) { out += text[at++]; continue; }
            at += 2;
            if (kind == 's') out += ets::stringify_any(value); else if (kind == 'd' || kind == 'i' || kind == 'f') out += formatNumber(value, kind); else out += inspect_text(value);
            return;
        }
        out += ' '; if constexpr (std::is_same_v<T, std::string>) out += value; else out += ets::stringify_any(value);
    };
    (place(values), ...); plain(); return out;
}
// Los argumentos de un pack llegan en una tupla.
template <typename... A> std::string formatText(const std::string& text, const std::tuple<A...>& values) { return std::apply([&](const auto&... value) { return formatText(text, value...); }, values); }

}  // namespace ets_node
