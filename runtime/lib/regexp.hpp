// Puente C++ mínimo de estatic:regexp (sin std::regex, sin <regex>, sin excepciones).
// El compilador de patrones, los metadatos, la PikeVM y la VM de backtracking
// viven 100 % en Estatic (runtime/lib/regexp.ts). Esta cabecera solo aporta:
//   1. Primitivas inline de lectura/búsqueda de bytes para el bucle caliente.
//   2. Registro de la VM escrita en Estatic para los métodos de string.
//   3. Sobrecargas ets::string_{replace,replaceAll,match,matchAll,search,split}
//      que leen directamente el bytecode ya compilado en los campos del RegExp.
#pragma once
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>
#include <vector>
#include "runtime/ets_optional.hpp"

namespace ets_regexp {

[[noreturn]] inline void syntaxError(const std::string& message) {
    std::fputs(("SyntaxError: " + message + "\n").c_str(), stderr);
    std::exit(1);
}

// Primitivas inline de bajo nivel sobre bytes UTF-8 (cero copias, -fno-exceptions).
inline int32_t byteLen(const std::string& text) {
    return static_cast<int32_t>(text.size());
}

inline int32_t byteAt(const std::string& text, int32_t index) {
    if (index < 0 || static_cast<std::size_t>(index) >= text.size()) return -1;
    return static_cast<int32_t>(static_cast<unsigned char>(text[static_cast<std::size_t>(index)]));
}

inline int32_t ctz64(uint64_t x) {
    return x == 0 ? 64 : static_cast<int32_t>(__builtin_ctzll(x));
}

inline int32_t findByte(const std::string& text, int32_t byte, int32_t from) {
    if (from < 0) from = 0;
    if (static_cast<std::size_t>(from) >= text.size()) return -1;
    const void* hit = std::memchr(
        text.data() + static_cast<std::size_t>(from),
        byte & 0xFF,
        text.size() - static_cast<std::size_t>(from));
    if (!hit) return -1;
    return static_cast<int32_t>(static_cast<const char*>(hit) - text.data());
}

inline int32_t findByte2(const std::string& text, int32_t b1, int32_t b2, int32_t from) {
    if (from < 0) from = 0;
    const std::size_t len = text.size();
    const auto* data = reinterpret_cast<const unsigned char*>(text.data());
    const unsigned char c1 = static_cast<unsigned char>(b1 & 0xFF);
    const unsigned char c2 = static_cast<unsigned char>(b2 & 0xFF);
    for (std::size_t i = static_cast<std::size_t>(from); i < len; ++i) {
        if (data[i] == c1 || data[i] == c2) return static_cast<int32_t>(i);
    }
    return -1;
}

inline int32_t findLiteral(const std::string& text, const std::string& literals, int32_t off, int32_t len, int32_t from) {
    if (from < 0) from = 0;
    if (len <= 0) return static_cast<std::size_t>(from) <= text.size() ? from : -1;
    if (off < 0 || static_cast<std::size_t>(off + len) > literals.size()) return -1;
    if (static_cast<std::size_t>(from) > text.size()) return -1;
    std::string_view hay(text);
    std::string_view needle(literals.data() + static_cast<std::size_t>(off), static_cast<std::size_t>(len));
    std::size_t pos = hay.find(needle, static_cast<std::size_t>(from));
    return pos == std::string_view::npos ? -1 : static_cast<int32_t>(pos);
}

inline unsigned char lowerAscii(unsigned char c) {
    return (c >= 'A' && c <= 'Z') ? static_cast<unsigned char>(c + 32) : c;
}

inline bool eqSlice(const std::string& text, int32_t pos, int32_t len, const std::string& literals, int32_t off, bool icase) {
    if (pos < 0 || len < 0 || off < 0) return false;
    if (static_cast<std::size_t>(pos + len) > text.size()) return false;
    if (static_cast<std::size_t>(off + len) > literals.size()) return false;
    if (!icase) {
        return std::memcmp(text.data() + static_cast<std::size_t>(pos), literals.data() + static_cast<std::size_t>(off), static_cast<std::size_t>(len)) == 0;
    }
    const auto* a = reinterpret_cast<const unsigned char*>(text.data() + static_cast<std::size_t>(pos));
    const auto* b = reinterpret_cast<const unsigned char*>(literals.data() + static_cast<std::size_t>(off));
    for (int32_t i = 0; i < len; ++i) {
        if (lowerAscii(a[i]) != lowerAscii(b[i])) return false;
    }
    return true;
}

inline bool eqSubstr(const std::string& text, int32_t p1, int32_t p2, int32_t len, bool icase) {
    if (p1 < 0 || p2 < 0 || len < 0) return false;
    if (static_cast<std::size_t>(p1 + len) > text.size() || static_cast<std::size_t>(p2 + len) > text.size()) return false;
    if (!icase) {
        return std::memcmp(text.data() + static_cast<std::size_t>(p1), text.data() + static_cast<std::size_t>(p2), static_cast<std::size_t>(len)) == 0;
    }
    const auto* a = reinterpret_cast<const unsigned char*>(text.data() + static_cast<std::size_t>(p1));
    const auto* b = reinterpret_cast<const unsigned char*>(text.data() + static_cast<std::size_t>(p2));
    for (int32_t i = 0; i < len; ++i) {
        if (lowerAscii(a[i]) != lowerAscii(b[i])) return false;
    }
    return true;
}

inline int32_t findFirstMask(const std::string& text, const std::vector<uint32_t>& classes, int32_t from) {
    if (from < 0) from = 0;
    if (classes.size() < 8) return -1;
    const std::size_t len = text.size();
    const auto* data = reinterpret_cast<const unsigned char*>(text.data());
    uint32_t m[8];
    for (int w = 0; w < 8; ++w) m[w] = classes[static_cast<std::size_t>(w)];
    for (std::size_t i = static_cast<std::size_t>(from); i < len; ++i) {
        unsigned char c = data[i];
        if ((m[c >> 5] >> (c & 31)) & 1u) return static_cast<int32_t>(i);
    }
    return -1;
}

inline std::vector<int32_t> allocI32(int32_t n, int32_t fill) {
    return std::vector<int32_t>(n > 0 ? static_cast<std::size_t>(n) : std::size_t{0}, fill);
}

inline std::string sliceBytes(const std::string& text, int32_t from, int32_t to) {
    if (from < 0 || to <= from) return std::string();
    const std::size_t len = text.size();
    const std::size_t s = static_cast<std::size_t>(from);
    if (s >= len) return std::string();
    const std::size_t e = std::min(static_cast<std::size_t>(to), len);
    return text.substr(s, e - s);
}

// Sin match: undefined / null en JavaScript.
inline ets::Optional<std::vector<std::string>> missing() {
    return ets::Optional<std::vector<std::string>>::missing();
}

// Registro de la VM pura escrita en Estatic (runtime/lib/regexp.ts).
using ExecFn = std::function<std::vector<int32_t>(
    const std::vector<int32_t>&,
    const std::vector<uint32_t>&,
    const std::string&,
    const std::vector<int32_t>&,
    const std::string&,
    int32_t,
    bool)>;

inline ExecFn& engineSlot() {
    static ExecFn fn;
    return fn;
}

template<class F>
inline void registerEngine(F&& fn) {
    engineSlot() = std::forward<F>(fn);
}

// Vista sin copias sobre el bytecode precompilado guardado en un RegExp.
struct ProgramView {
    const std::string* flags = nullptr;
    const std::vector<int32_t>* code = nullptr;
    const std::vector<uint32_t>* classes = nullptr;
    const std::string* literals = nullptr;
    const std::vector<int32_t>* meta = nullptr;
    const std::vector<std::string>* groupNames = nullptr;
};

template<class R>
inline ProgramView viewOf(const R& regexp) {
    ProgramView v;
    regexp.ets_fields([&](const char* name, const auto& field) {
        using T = std::remove_cvref_t<decltype(field.get())>;
        if constexpr (std::is_same_v<T, std::string>) {
            if (std::strcmp(name, "flags") == 0) v.flags = &field.get();
            else if (std::strcmp(name, "literals") == 0) v.literals = &field.get();
        } else if constexpr (std::is_same_v<T, std::vector<int32_t>>) {
            if (std::strcmp(name, "code") == 0) v.code = &field.get();
            else if (std::strcmp(name, "meta") == 0) v.meta = &field.get();
        } else if constexpr (std::is_same_v<T, std::vector<uint32_t>>) {
            if (std::strcmp(name, "classes") == 0) v.classes = &field.get();
        } else if constexpr (std::is_same_v<T, std::vector<std::string>>) {
            if (std::strcmp(name, "groupNames") == 0) v.groupNames = &field.get();
        }
    });
    return v;
}

inline bool hasFlag(const ProgramView& v, char flag) {
    return v.flags && v.flags->find(flag) != std::string::npos;
}

inline std::vector<int32_t> execView(const ProgramView& v, const std::string& text, int32_t from, bool anchored) {
    static const std::vector<int32_t> emptyI32;
    static const std::vector<uint32_t> emptyU32;
    static const std::string emptyStr;
    auto& fn = engineSlot();
    if (!fn || !v.code || !v.meta) return {};
    return fn(*v.code, v.classes ? *v.classes : emptyU32, v.literals ? *v.literals : emptyStr, *v.meta, text, from, anchored);
}

inline std::string sliceGroup(const std::string& text, const std::vector<int32_t>& offsets, std::size_t group) {
    const std::size_t idx = group * 2;
    if (idx + 1 >= offsets.size()) return std::string();
    const int32_t a = offsets[idx], b = offsets[idx + 1];
    if (a < 0 || b < a || static_cast<std::size_t>(b) > text.size()) return std::string();
    return text.substr(static_cast<std::size_t>(a), static_cast<std::size_t>(b - a));
}

inline bool hasAnyNamedGroup(const ProgramView& v) {
    if (!v.groupNames) return false;
    for (const auto& n : *v.groupNames) if (!n.empty()) return true;
    return false;
}

// Expansión de reemplazo ECMAScript: $&, $1..$99, $<name>, $`, $', $$.
inline void expand(std::string& out, const std::string& text, const ProgramView& v, const std::vector<int32_t>& offsets, const std::string& replacement) {
    const std::size_t numGroups = offsets.size() / 2;
    const bool namedAvailable = hasAnyNamedGroup(v);
    for (std::size_t at = 0; at < replacement.size(); ++at) {
        const char next = (replacement[at] == '$' && at + 1 < replacement.size()) ? replacement[at + 1] : '\0';
        if (next == '$') { out += '$'; ++at; }
        else if (next == '&') { out += sliceGroup(text, offsets, 0); ++at; }
        else if (next == '`') { out.append(text, 0, static_cast<std::size_t>(offsets[0])); ++at; }
        else if (next == '\'') { out.append(text, static_cast<std::size_t>(offsets[1]), std::string::npos); ++at; }
        else if (next == '<' && namedAvailable) {
            std::size_t close = replacement.find('>', at + 2);
            if (close == std::string::npos) { out += '$'; continue; }
            std::string_view gname(replacement.data() + at + 2, close - (at + 2));
            for (std::size_t gi = 0; gi < v.groupNames->size(); ++gi) {
                if ((*v.groupNames)[gi] == gname) {
                    out += sliceGroup(text, offsets, gi + 1);
                    break;
                }
            }
            at = close;
        } else if (next >= '0' && next <= '9') {
            std::size_t group = static_cast<std::size_t>(next - '0'), size = 1;
            if (at + 2 < replacement.size() && replacement[at + 2] >= '0' && replacement[at + 2] <= '9') {
                const std::size_t two = group * 10 + static_cast<std::size_t>(replacement[at + 2] - '0');
                if (two >= 1 && two < numGroups) { group = two; size = 2; }
            }
            if (group >= 1 && group < numGroups) { out += sliceGroup(text, offsets, group); at += size; }
            else out += '$';
        } else {
            out += replacement[at];
        }
    }
}

struct Part {
    std::string text; double number;
    operator std::string() const { return text; }
    operator double() const { return number; }
};
template<class F, std::size_t... I> std::string callWith(const F& fn, const std::vector<Part>& parts, std::index_sequence<I...>) { return fn(parts[I]...); }
template<class F, std::size_t N, class... P> std::string callReplacer(const F& fn, const std::vector<Part>& parts) {
    if constexpr (std::is_invocable_v<const F&, P...>) return callWith(fn, parts, std::make_index_sequence<N>());
    else return callReplacer<F, N + 1, P..., Part>(fn, parts);
}

inline int32_t advanceUtf8(const std::string& text, int32_t pos, bool unicode) {
    if (pos >= static_cast<int32_t>(text.size())) return pos + 1;
    if (!unicode) return pos + 1;
    unsigned char b = static_cast<unsigned char>(text[static_cast<std::size_t>(pos)]);
    if (b < 0x80) return pos + 1;
    if ((b & 0xE0) == 0xC0 && pos + 1 < static_cast<int32_t>(text.size())) return pos + 2;
    if ((b & 0xF0) == 0xE0 && pos + 2 < static_cast<int32_t>(text.size())) return pos + 3;
    if ((b & 0xF8) == 0xF0 && pos + 3 < static_cast<int32_t>(text.size())) return pos + 4;
    return pos + 1;
}

template<class F>
inline std::string replaceMatches(const std::string& value, const ProgramView& v, F&& put) {
    const bool global = hasFlag(v, 'g');
    const bool unicode = hasFlag(v, 'u');
    const int32_t len = static_cast<int32_t>(value.size());
    std::string out;
    out.reserve(value.size());
    int32_t last = 0;
    int32_t pos = 0;
    while (pos <= len) {
        auto offsets = execView(v, value, pos, false);
        if (offsets.empty()) break;
        const int32_t start = offsets[0], end = offsets[1];
        out.append(value, static_cast<std::size_t>(last), static_cast<std::size_t>(start - last));
        put(out, offsets);
        last = end;
        if (!global) break;
        pos = (end == start) ? advanceUtf8(value, end, unicode) : end;
    }
    out.append(value, static_cast<std::size_t>(last), std::string::npos);
    return out;
}

template<class R> concept Pattern = requires(const R& value) { value.ets_fields([](const char*, const auto&) {}); };

}  // namespace ets_regexp

namespace ets {

template<ets_regexp::Pattern R, typename With>
std::string string_replace(const std::string& value, const R& regexp, const With& replacement) {
    auto v = ets_regexp::viewOf(regexp);
    return ets_regexp::replaceMatches(value, v, [&](std::string& out, const std::vector<int32_t>& offsets) {
        if constexpr (std::is_convertible_v<const With&, std::string>) {
            ets_regexp::expand(out, value, v, offsets, replacement);
        } else {
            std::vector<ets_regexp::Part> parts;
            const std::size_t numGroups = offsets.size() / 2;
            parts.reserve(numGroups + 2);
            for (std::size_t group = 0; group < numGroups; ++group) {
                parts.push_back({ets_regexp::sliceGroup(value, offsets, group), 0});
            }
            parts.push_back({"", static_cast<double>(offsets[0])});
            parts.push_back({value, 0});
            out += ets_regexp::callReplacer<With, 0>(replacement, parts);
        }
    });
}

template<ets_regexp::Pattern R, typename With>
std::string string_replaceAll(const std::string& value, const R& regexp, const With& replacement) {
    auto v = ets_regexp::viewOf(regexp);
    if (!ets_regexp::hasFlag(v, 'g')) {
        std::fputs("TypeError: replaceAll must be called with a global RegExp\n", stderr);
        std::exit(1);
    }
    return string_replace(value, regexp, replacement);
}

template<ets_regexp::Pattern R>
ets::Optional<std::vector<std::string>> string_match(const std::string& value, const R& regexp) {
    auto v = ets_regexp::viewOf(regexp);
    const bool global = ets_regexp::hasFlag(v, 'g');
    const bool unicode = ets_regexp::hasFlag(v, 'u');
    const int32_t len = static_cast<int32_t>(value.size());
    std::vector<std::string> result;
    if (global) {
        int32_t pos = 0;
        while (pos <= len) {
            auto offsets = ets_regexp::execView(v, value, pos, false);
            if (offsets.empty()) break;
            result.push_back(ets_regexp::sliceGroup(value, offsets, 0));
            pos = (offsets[1] == offsets[0]) ? ets_regexp::advanceUtf8(value, offsets[1], unicode) : offsets[1];
        }
    } else {
        auto offsets = ets_regexp::execView(v, value, 0, false);
        if (!offsets.empty()) {
            const std::size_t numGroups = offsets.size() / 2;
            result.reserve(numGroups);
            for (std::size_t group = 0; group < numGroups; ++group) {
                result.push_back(ets_regexp::sliceGroup(value, offsets, group));
            }
        }
    }
    if (result.empty()) return ets_regexp::missing();
    return ets::Optional<std::vector<std::string>>(std::move(result));
}

template<ets_regexp::Pattern R>
std::vector<std::vector<std::string>> string_matchAll(const std::string& value, const R& regexp) {
    auto v = ets_regexp::viewOf(regexp);
    if (!ets_regexp::hasFlag(v, 'g')) {
        std::fputs("TypeError: matchAll must be called with a global RegExp\n", stderr);
        std::exit(1);
    }
    const bool unicode = ets_regexp::hasFlag(v, 'u');
    const int32_t len = static_cast<int32_t>(value.size());
    std::vector<std::vector<std::string>> result;
    int32_t pos = 0;
    while (pos <= len) {
        auto offsets = ets_regexp::execView(v, value, pos, false);
        if (offsets.empty()) break;
        const std::size_t numGroups = offsets.size() / 2;
        std::vector<std::string> groups;
        groups.reserve(numGroups);
        for (std::size_t group = 0; group < numGroups; ++group) {
            groups.push_back(ets_regexp::sliceGroup(value, offsets, group));
        }
        result.push_back(std::move(groups));
        pos = (offsets[1] == offsets[0]) ? ets_regexp::advanceUtf8(value, offsets[1], unicode) : offsets[1];
    }
    return result;
}

template<ets_regexp::Pattern R>
double string_search(const std::string& value, const R& regexp) {
    auto v = ets_regexp::viewOf(regexp);
    auto offsets = ets_regexp::execView(v, value, 0, false);
    if (offsets.empty()) return -1.0;
    return static_cast<double>(offsets[0]);
}

template<ets_regexp::Pattern R>
std::vector<std::string> string_split(const std::string& value, const R& regexp) {
    auto v = ets_regexp::viewOf(regexp);
    const bool unicode = ets_regexp::hasFlag(v, 'u');
    const int32_t len = static_cast<int32_t>(value.size());
    std::vector<std::string> result;
    if (len == 0) {
        auto offsets = ets_regexp::execView(v, value, 0, true);
        if (offsets.empty()) result.push_back(value);
        return result;
    }
    int32_t last = 0;
    int32_t pos = 0;
    while (pos <= len) {
        auto offsets = ets_regexp::execView(v, value, pos, false);
        if (offsets.empty()) break;
        const int32_t at = offsets[0], end = offsets[1], size = end - at;
        if (size == 0 && (at == last || at >= len)) {
            pos = ets_regexp::advanceUtf8(value, at, unicode);
            continue;
        }
        result.push_back(value.substr(static_cast<std::size_t>(last), static_cast<std::size_t>(at - last)));
        const std::size_t numGroups = offsets.size() / 2;
        for (std::size_t group = 1; group < numGroups; ++group) {
            result.push_back(ets_regexp::sliceGroup(value, offsets, group));
        }
        last = end;
        pos = (size == 0) ? ets_regexp::advanceUtf8(value, end, unicode) : end;
    }
    result.push_back(value.substr(static_cast<std::size_t>(last)));
    return result;
}

}  // namespace ets
