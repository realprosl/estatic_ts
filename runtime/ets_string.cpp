// Implementación de runtime/ets_string.hpp (#450). Con ETS_RUNTIME_PRECOMPILED la compila
// ets_core.cpp; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/ets_string.hpp"
#include <algorithm>
#include <cctype>
#include <charconv>
#include <cmath>
#include <cstring>
#include <limits>
#include <sstream>

namespace ets {
ETS_API double string_length(const std::string& value) {
    return static_cast<double>(value.size());
}
ETS_API std::string string_charAt(const std::string& value, double index) {
    if (std::isnan(index)) index = 0.0;
    if (index < 0 || index >= static_cast<double>(value.size())) return std::string();
    return std::string(1, value[static_cast<std::size_t>(index)]);
}
ETS_API double string_charCodeAt(const std::string& value, double index) {
    if (std::isnan(index)) index = 0.0;
    if (index < 0 || index >= static_cast<double>(value.size())) return std::numeric_limits<double>::quiet_NaN();
    return static_cast<unsigned char>(value[static_cast<std::size_t>(index)]);
}
ETS_API Optional<std::string> string_at(const std::string& value, double index) {
    if (std::isnan(index)) index = 0.0;
    index = std::trunc(index);
    if (index < 0) index += static_cast<double>(value.size());
    if (index < 0 || index >= static_cast<double>(value.size())) return {};
    return std::string(1, value[static_cast<std::size_t>(index)]);
}
ETS_API Optional<double> string_codePointAt(const std::string& value, double index) {
    if (std::isnan(index)) index = 0.0;
    if (index < 0 || index >= static_cast<double>(value.size())) return {};
    const auto at = static_cast<std::size_t>(index);
    const auto lead = static_cast<unsigned char>(value[at]);
    int extra = 0; std::uint32_t code = lead;
    if (lead >= 0xF0 && lead < 0xF8) { extra = 3; code = lead & 0x07; }
    else if (lead >= 0xE0) { extra = 2; code = lead & 0x0F; }
    else if (lead >= 0xC0) { extra = 1; code = lead & 0x1F; }
    if (lead >= 0xF8 || (lead >= 0x80 && lead < 0xC0) || at + extra >= value.size()) return static_cast<double>(lead);
    for (int k = 1; k <= extra; ++k) {
        const auto next = static_cast<unsigned char>(value[at + k]);
        if ((next & 0xC0) != 0x80) return static_cast<double>(lead);
        code = (code << 6) | (next & 0x3F);
    }
    return static_cast<double>(code);
}
ETS_API double string_indexOf(const std::string& value, const std::string& needle, double start) {
    std::size_t from = 0;
    if (start > 0.0) from = start > static_cast<double>(value.size()) ? value.size() : static_cast<std::size_t>(start);
    if (needle.empty()) return static_cast<double>(from);
    const auto found = value.find(needle, from);
    return found == std::string::npos ? -1.0 : static_cast<double>(found);
}
ETS_API double string_lastIndexOf(const std::string& value, const std::string& needle,
                                 double from) {
    if (std::isnan(from)) from = std::numeric_limits<double>::infinity();
    std::size_t limit = value.size();
    if (from < 0) limit = 0;
    else if (from < static_cast<double>(value.size())) limit = static_cast<std::size_t>(from);
    if (needle.empty()) return static_cast<double>(limit);
    const auto found = value.rfind(needle, limit);
    return found == std::string::npos ? -1.0 : static_cast<double>(found);
}
ETS_API bool string_includes(const std::string& value, const std::string& needle, double start) {
    if (needle.empty()) return true;
    std::size_t from = 0;
    if (start > 0.0) from = static_cast<std::size_t>(start);
    if (from > value.size()) return false;
    return value.find(needle, from) != std::string::npos;
}
ETS_API bool string_startsWith(const std::string& value, const std::string& prefix, double position) {
    std::size_t from = 0;
    if (position > 0.0) from = position > static_cast<double>(value.size()) ? value.size() : static_cast<std::size_t>(position);
    return value.size() - from >= prefix.size() && value.compare(from, prefix.size(), prefix) == 0;
}
ETS_API bool string_endsWith(const std::string& value, const std::string& suffix,
                            double endPosition) {
    std::size_t end = value.size();
    if (std::isnan(endPosition) || endPosition < 0) end = 0;
    else if (endPosition < static_cast<double>(value.size())) end = static_cast<std::size_t>(endPosition);
    return end >= suffix.size() && value.compare(end - suffix.size(), suffix.size(), suffix) == 0;
}
ETS_API std::string string_slice(const std::string& value, double start,
                                double end) {
    const auto size = static_cast<double>(value.size());
    auto clamp = [size](double n) {
        if (n < 0) n = size + n;
        if (n < 0) n = 0;
        if (n > size) n = size;
        return static_cast<std::size_t>(n);
    };
    const auto s = clamp(start);
    const auto e = clamp(end);
    if (e <= s) return std::string();
    return value.substr(s, e - s);
}
ETS_API std::string string_substring(const std::string& value, double start,
                                    double end) {
    const auto size = static_cast<double>(value.size());
    auto toPos = [size](double n) {
        if (n < 0) n = 0;
        if (n > size) n = size;
        return static_cast<std::size_t>(n);
    };
    auto s = toPos(start);
    auto e = toPos(end);
    if (e < s) std::swap(s, e);
    if (e == s) return std::string();
    return value.substr(s, e - s);
}
ETS_API std::string string_substr(const std::string& value, double start,
                                 double length) {
    const auto size = static_cast<double>(value.size());
    double s = start;
    if (s < 0) s = size + s;
    if (s < 0) s = 0;
    if (s > size) return std::string();
    const auto from = static_cast<std::size_t>(s);
    const auto remaining = size - s;
    const auto len = static_cast<std::size_t>(length < 0 ? 0 : (length > remaining ? remaining : length));
    return value.substr(from, len);
}
ETS_API std::vector<std::string> string_split(const std::string& value, const std::string& separator,
                                             double limit) {
    std::vector<std::string> result;
    // Como JavaScript: limit se convierte a uint32 (negativo = muy grande).
    std::size_t max = std::numeric_limits<std::size_t>::max();
    if (!std::isnan(limit) && !std::isinf(limit)) max = static_cast<std::size_t>(static_cast<std::uint32_t>(static_cast<std::int64_t>(std::trunc(limit))));
    else if (std::isnan(limit)) max = 0;
    if (max == 0) return result;
    if (separator.empty()) {
        for (std::size_t at = 0; at < value.size() && result.size() < max;) result.push_back(string_next(value, at));
        return result;
    }
    std::size_t start = 0;
    while (result.size() < max) {
        const auto pos = value.find(separator, start);
        if (pos == std::string::npos) {
            result.push_back(value.substr(start));
            break;
        }
        result.push_back(value.substr(start, pos - start));
        start = pos + separator.size();
    }
    return result;
}
ETS_API std::string string_trim(const std::string& value) {
    const auto first = value.find_first_not_of(" \t\r\n\v\f");
    if (first == std::string::npos) return std::string();
    const auto last = value.find_last_not_of(" \t\r\n\v\f");
    return value.substr(first, last - first + 1);
}
ETS_API std::string string_trimStart(const std::string& value) {
    const auto first = value.find_first_not_of(" \t\r\n\v\f");
    if (first == std::string::npos) return std::string();
    return value.substr(first);
}
ETS_API std::string string_trimEnd(const std::string& value) {
    const auto last = value.find_last_not_of(" \t\r\n\v\f");
    if (last == std::string::npos) return std::string();
    return value.substr(0, last + 1);
}
ETS_API std::string string_trimLeft(const std::string& value) { return string_trimStart(value); }
ETS_API std::string string_trimRight(const std::string& value) { return string_trimEnd(value); }
ETS_API void append_utf8(std::string& out, double number) {
    std::uint32_t code = 0xFFFD;
    if (!std::isnan(number) && number >= 0 && number <= 0x10FFFF) code = static_cast<std::uint32_t>(number);
    if (code < 0x80) out.push_back(static_cast<char>(code));
    else if (code < 0x800) { out.push_back(static_cast<char>(0xC0 | (code >> 6))); out.push_back(static_cast<char>(0x80 | (code & 0x3F))); }
    else if (code < 0x10000) { out.push_back(static_cast<char>(0xE0 | (code >> 12))); out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F))); out.push_back(static_cast<char>(0x80 | (code & 0x3F))); }
    else { out.push_back(static_cast<char>(0xF0 | (code >> 18))); out.push_back(static_cast<char>(0x80 | ((code >> 12) & 0x3F))); out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F))); out.push_back(static_cast<char>(0x80 | (code & 0x3F))); }
}
ETS_API std::string string_toLowerCase(const std::string& value) {
    std::string out;
    out.resize(value.size());
    for (std::size_t i = 0; i < value.size(); ++i) {
        out[i] = static_cast<char>(std::tolower(static_cast<unsigned char>(value[i])));
    }
    return out;
}
ETS_API std::string string_toUpperCase(const std::string& value) {
    std::string out;
    out.resize(value.size());
    for (std::size_t i = 0; i < value.size(); ++i) {
        out[i] = static_cast<char>(std::toupper(static_cast<unsigned char>(value[i])));
    }
    return out;
}
ETS_API std::string string_repeat(const std::string& value, double count) {
    const auto n = static_cast<std::size_t>(count < 0 ? 0 : count);
    if (n == 0 || value.empty()) return std::string();
    std::string out;
    out.reserve(value.size() * n);
    for (std::size_t i = 0; i < n; ++i) out.append(value);
    return out;
}
ETS_API std::string string_padStart(const std::string& value, double targetLength, const std::string& pad) {
    const auto target = static_cast<std::size_t>(targetLength < 0 ? 0 : targetLength);
    if (value.size() >= target) return value;
    if (pad.empty()) return value;  // TS devuelve value sin pad si pad vacio
    const std::size_t need = target - value.size();
    std::string out;
    out.reserve(target);
    if (pad.size() >= need) {
        out.append(pad, 0, need);
    } else {
        const std::size_t fullRepeats = need / pad.size();
        const std::size_t tail = need % pad.size();
        for (std::size_t i = 0; i < fullRepeats; ++i) out.append(pad);
        out.append(pad, 0, tail);
    }
    out.append(value);
    return out;
}
ETS_API std::string string_padEnd(const std::string& value, double targetLength, const std::string& pad) {
    const auto target = static_cast<std::size_t>(targetLength < 0 ? 0 : targetLength);
    if (value.size() >= target) return value;
    if (pad.empty()) return value;
    const std::size_t need = target - value.size();
    std::string out;
    out.reserve(target);
    out.append(value);
    if (pad.size() >= need) {
        out.append(pad, 0, need);
    } else {
        const std::size_t fullRepeats = need / pad.size();
        const std::size_t tail = need % pad.size();
        for (std::size_t i = 0; i < fullRepeats; ++i) out.append(pad);
        out.append(pad, 0, tail);
    }
    return out;
}
namespace {
void appendReplacement(std::string& out, const std::string& value, std::size_t pos, std::size_t matchLen, const std::string& replacement) {
    for (std::size_t i = 0; i < replacement.size(); ++i) {
        if (replacement[i] == '$' && i + 1 < replacement.size()) {
            const char next = replacement[i + 1];
            if (next == '$') { out.push_back('$'); ++i; continue; }
            if (next == '&') { out.append(value, pos, matchLen); ++i; continue; }
            if (next == '`') { out.append(value, 0, pos); ++i; continue; }
            if (next == '\'') { out.append(value, pos + matchLen, std::string::npos); ++i; continue; }
        }
        out.push_back(replacement[i]);
    }
}
std::size_t utf8CharWidth(const std::string& value, std::size_t pos) {
    const unsigned char c = static_cast<unsigned char>(value[pos]);
    std::size_t step = 1;
    if ((c & 0xE0) == 0xC0) step = 2;
    else if ((c & 0xF0) == 0xE0) step = 3;
    else if ((c & 0xF8) == 0xF0) step = 4;
    if (pos + step > value.size()) step = value.size() - pos;
    return step;
}
}  // namespace
ETS_API std::string string_replace(const std::string& value, const std::string& search, const std::string& replacement) {
    if (search.empty()) {
        std::string out;
        out.reserve(value.size() + replacement.size());
        appendReplacement(out, value, 0, 0, replacement);
        out.append(value);
        return out;
    }
    const auto pos = value.find(search);
    if (pos == std::string::npos) return value;
    std::string out;
    out.reserve(value.size() - search.size() + replacement.size());
    out.append(value, 0, pos);
    appendReplacement(out, value, pos, search.size(), replacement);
    out.append(value, pos + search.size(), std::string::npos);
    return out;
}
ETS_API std::string string_replaceAll(const std::string& value, const std::string& search, const std::string& replacement) {
    if (search.empty()) {
        std::string out;
        out.reserve(value.size() + replacement.size() * (value.size() + 1));
        std::size_t pos = 0;
        appendReplacement(out, value, 0, 0, replacement);
        while (pos < value.size()) {
            const std::size_t step = utf8CharWidth(value, pos);
            out.append(value, pos, step);
            pos += step;
            appendReplacement(out, value, pos, 0, replacement);
        }
        return out;
    }
    std::string out;
    out.reserve(value.size());
    std::size_t start = 0;
    while (true) {
        const auto pos = value.find(search, start);
        if (pos == std::string::npos) {
            out.append(value, start, std::string::npos);
            break;
        }
        out.append(value, start, pos - start);
        appendReplacement(out, value, pos, search.size(), replacement);
        start = pos + search.size();
    }
    return out;
}
ETS_API double string_localeCompare(const std::string& a, const std::string& b) {
    const int cmp = a.compare(b);
    if (cmp < 0) return -1.0;
    if (cmp > 0) return 1.0;
    return 0.0;
}
ETS_API std::string string_toString(const std::string& value) {
    return value;
}
ETS_API std::string js_number(double value) {
    if (value != value) return "NaN";
    // -0 se conserva (como console.log); el compilador lo necesita para sus constantes.
    if (value == 0) return std::signbit(value) ? "-0" : "0";
    if (value == HUGE_VAL) return "Infinity";
    if (value == -HUGE_VAL) return "-Infinity";
    char buffer[64];
    // Vía rápida (#460): con un entero de |x| < 2^53 las cifras más cortas que
    // identifican el double son las del propio entero.
    constexpr double exactLimit = 9007199254740992.0;
    if (value > -exactLimit && value < exactLimit) {
        const long long integer = static_cast<long long>(value);
        if (static_cast<double>(integer) == value) return std::string(buffer, std::to_chars(buffer, buffer + sizeof(buffer), integer).ptr);
    }
    const auto converted = std::to_chars(buffer, buffer + sizeof(buffer), value, std::chars_format::scientific);
    if (converted.ec != std::errc{}) return std::string();
    std::string text(buffer, converted.ptr);
    std::string sign; if (text[0] == '-') { sign = "-"; text.erase(0, 1); }
    const std::size_t e = text.find('e');
    std::string digits = text.substr(0, e); digits.erase(std::remove(digits.begin(), digits.end(), '.'), digits.end());
    const int exponent = std::stoi(text.substr(e + 1));
    const int k = static_cast<int>(digits.size()); const int n = exponent + 1;
    if (k <= n && n <= 21) return sign + digits + std::string(static_cast<std::size_t>(n - k), '0');
    if (0 < n && n <= 21) return sign + digits.substr(0, static_cast<std::size_t>(n)) + "." + digits.substr(static_cast<std::size_t>(n));
    if (-6 < n && n <= 0) return sign + "0." + std::string(static_cast<std::size_t>(-n), '0') + digits;
    const int shown = n - 1;
    return sign + digits.substr(0, 1) + (k > 1 ? "." + digits.substr(1) : std::string()) + "e" + (shown >= 0 ? "+" : "-") + std::to_string(shown >= 0 ? shown : -shown);
}
ETS_API std::string string_numberToString(double value) {
    return js_number(value);
}
ETS_API std::string numberToString(double value) {
    return string_numberToString(value);
}
ETS_API std::size_t string_size(double value) noexcept {
    return js_number(value).size();
}
} // namespace ets
namespace ets::detail {
ETS_API void append_to(std::string& out, const std::string& s) { out.append(s); }
ETS_API void append_to(std::string& out, const char* s) { out.append(s); }
ETS_API void append_to(std::string& out, char c) { out.push_back(c); }
ETS_API void append_to(std::string& out, double v) { out.append(v == 0 ? "0" : js_number(v)); } // "" + -0 es "0"
ETS_API void append_to(std::string& out, float v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, int v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, long v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, long long v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, unsigned v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, unsigned long v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, unsigned long long v) { append_to(out, static_cast<double>(v)); }
ETS_API void append_to(std::string& out, bool b) { b ? out.append("true", 4) : out.append("false", 5); }
} // namespace ets::detail
namespace ets {
ETS_API double length(const std::string& value) {
    return static_cast<double>(value.size());
}
ETS_API std::string inspect_string(const std::string& text) {
    char quote = '\'';
    if (text.find('\'') != std::string::npos) {
        if (text.find('"') == std::string::npos) quote = '"';
        else if (text.find('`') == std::string::npos) quote = '`';
    }
    std::string result(1, quote);
    for (const char c : text) {
        if (c == quote || c == '\\') { result += '\\'; result += c; }
        else if (c == '\n') result += "\\n";
        else if (c == '\t') result += "\\t";
        else if (c == '\r') result += "\\r";
        else if (c == '\b') result += "\\b";
        else if (c == '\f') result += "\\f";
        else if (c == '\v') result += "\\v";
        else if (static_cast<unsigned char>(c) < 0x20 || c == 0x7f) {
            static const char* digits = "0123456789ABCDEF";
            result += "\\x"; result += digits[(static_cast<unsigned char>(c) >> 4) & 0xF]; result += digits[static_cast<unsigned char>(c) & 0xF];
        } else result += c;
    }
    result += quote;
    return result;
}
ETS_API std::vector<std::string> inspect_group(const InspectContext& ctx, const std::vector<std::string>& output, bool numbers, bool more) {
    const std::size_t outputLength = more ? output.size() - 1 : output.size();
    const double separatorSpace = 2;
    std::vector<double> dataLen(outputLength);
    double totalLength = 0, maxLength = 0;
    for (std::size_t i = 0; i < outputLength; ++i) {
        const double len = static_cast<double>(output[i].size());
        dataLen[i] = len; totalLength += len + separatorSpace;
        if (maxLength < len) maxLength = len;
    }
    const double actualMax = maxLength + separatorSpace;
    if (!(actualMax * 3 + ctx.indentation < 80 && (totalLength / actualMax > 5 || maxLength <= 6))) return output;
    const double averageBias = std::sqrt(actualMax - totalLength / static_cast<double>(output.size()));
    const double biasedMax = std::max(actualMax - 3 - averageBias, 1.0);
    double columns = std::round(std::sqrt(2.5 * biasedMax * static_cast<double>(outputLength)) / biasedMax);
    columns = std::min({columns, std::floor((80 - ctx.indentation) / actualMax), 3.0 * 4, 15.0});
    if (columns <= 1) return output;
    const std::size_t cols = static_cast<std::size_t>(columns);
    std::vector<double> maxLineLength;
    for (std::size_t i = 0; i < cols; ++i) {
        double lineLength = 0;
        for (std::size_t j = i; j < output.size(); j += cols) if (j < outputLength && dataLen[j] > lineLength) lineLength = dataLen[j];
        maxLineLength.push_back(lineLength + separatorSpace);
    }
    auto pad = [&](const std::string& text, double width) {
        const std::size_t w = width > 0 ? static_cast<std::size_t>(width) : 0;
        if (text.size() >= w) return text;
        return numbers ? std::string(w - text.size(), ' ') + text : text + std::string(w - text.size(), ' ');
    };
    std::vector<std::string> grouped;
    for (std::size_t i = 0; i < outputLength; i += cols) {
        const std::size_t max = std::min(i + cols, outputLength);
        std::string line;
        std::size_t j = i;
        for (; j < max - 1; ++j) line += pad(output[j] + ", ", maxLineLength[j - i]);
        if (numbers) line += pad(output[j], maxLineLength[j - i] - separatorSpace);
        else line += output[j];
        grouped.push_back(line);
    }
    if (more) grouped.push_back(output.back());
    return grouped;
}
ETS_API std::string inspect_join(const InspectContext& ctx, std::vector<std::string> output, const std::string& base,
                                const std::string& open, const std::string& close, bool array, bool numbers, bool more, int depth) {
    const std::size_t entries = output.size();
    if (array && entries > 6) output = inspect_group(ctx, output, numbers, more);
    if (ctx.currentDepth - depth < 3 && entries == output.size()) {
        const std::size_t start = output.size() + static_cast<std::size_t>(ctx.indentation) + open.size() + base.size() + 10;
        std::size_t total = output.size() + start;
        bool below = total + output.size() <= 80;
        for (const auto& entry : output) { if (!below) break; total += entry.size(); below = total <= 80; }
        if (below) {
            std::string joined;
            for (std::size_t i = 0; i < output.size(); ++i) { if (i > 0) joined += ", "; joined += output[i]; }
            if (joined.find('\n') == std::string::npos) return (base.empty() ? "" : base + " ") + open + " " + joined + " " + close;
        }
    }
    const std::string indentation = "\n" + std::string(static_cast<std::size_t>(ctx.indentation), ' ');
    std::string result = (base.empty() ? "" : base + " ") + open + indentation + "  ";
    for (std::size_t i = 0; i < output.size(); ++i) { if (i > 0) result += "," + indentation + "  "; result += output[i]; }
    return result + indentation + close;
}
} // namespace ets
