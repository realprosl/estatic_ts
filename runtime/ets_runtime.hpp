#pragma once

#include "runtime/ets_api.hpp"

// V16: runtime mínimo. Solo contiene lo que NO requiere otros headers
// runtime: tipos básicos, helpers globales, Map<K,V>, Set<T>, JSON.
//
// El resto (filesystem, async, net, process, path, struct ets_filesystem,
// struct ets_process, etc.) vive en `ets_runtime_full.hpp` y se incluye
// bajo demanda desde el codegen. El codegen detecta con un visitor si el
// programa usa alguno de esos símbolos (`fs.readFileSync`, `process.argv`,
// `JSON.stringify`, `path.join`, etc.) y solo entonces incluye el header
// completo. Para programas que solo usan `print`/`Map`/`Set`, este header
// basta.

#include "ets_map.hpp"
#include <cstddef>
#include <cstdlib>
#include <cctype>
#include <map>
#include <optional>
#include <string>
#include <type_traits>
#include <unordered_map>
#include <unordered_set>
#include <variant>
#include <vector>
#if defined(__APPLE__)
#include <cerrno>
#endif
#include "runtime/ets_core.hpp"
#include "runtime/ets_io.hpp"
#include "runtime/ets_string.hpp"
#include "runtime/ets_optional.hpp"
#include "runtime/ets_unq.hpp"
#include "runtime/ets_rc.hpp"

namespace std {
// `operator<<` para `std::variant`: imprime el valor activo.
template <typename... Types> requires (sizeof...(Types) > 0)
inline std::ostream& operator<<(std::ostream& stream, const std::variant<Types...>& value) {
    std::visit([&stream](const auto& inner) { ets::display(stream, inner); }, value);
    return stream;
}
} // namespace std

namespace ets {

// Map y Set con orden de inserción: runtime/ets_map.hpp.

} // namespace ets

// JSON API (estilo Node). NO requiere ets_async ni ets_file.
class ets_json_value {
public:
    using Array = std::vector<ets_json_value>;
    using Object = std::map<std::string, ets_json_value>;
    using Storage = std::variant<std::monostate, std::string, double, bool, Array, Object>;
    Storage storage;
    ets_json_value() : storage(std::monostate{}) {}
    ets_json_value(std::string value) : storage(std::move(value)) {}
    ets_json_value(double value) : storage(value) {}
    ets_json_value(bool value) : storage(value) {}
    ets_json_value(Array value) : storage(std::move(value)) {}
    ets_json_value(Object value) : storage(std::move(value)) {}
    bool isNull() const { return std::holds_alternative<std::monostate>(storage); }
    bool isString() const { return std::holds_alternative<std::string>(storage); }
    bool isNumber() const { return std::holds_alternative<double>(storage); }
    bool isBool() const { return std::holds_alternative<bool>(storage); }
    bool isArray() const { return std::holds_alternative<Array>(storage); }
    bool isObject() const { return std::holds_alternative<Object>(storage); }
};

struct ets_json_parser {
    std::size_t pos;
    std::string input;
    std::string error;
    explicit ets_json_parser(const std::string& src) : pos(0), input(src) {}
    static bool parseDocument(const std::string& src, ets_json_value& value, std::string& error);
    static ets_json_value parseValue(const std::string& src);
private:
    void skipWhitespace();
    bool consume(char c);
    ets_json_value parseAny();
    ets_json_value parseObject();
    ets_json_value parseArray();
    ets_json_value parseString();
    ets_json_value parseNumber();
    ets_json_value parseBool();
    ets_json_value parseNull();
};

struct ets_json {
    using Value = ets_json_value;
    using Array = ets_json_value::Array;
    using Object = ets_json_value::Object;
    static std::string parse(const std::string& input) noexcept;
    static Value parseValue(const std::string& input) noexcept;
    static std::string stringify(const Value& value);
    static std::string stringify(const std::string& value);
    static std::string stringify(const double value);
    static std::string stringify(const bool value);
private:
    static std::string stringifyValue(const ets_json_value::Storage& storage);
};

inline bool jsonIsString(const ets_json_value& v) { return v.isString(); }
inline bool jsonIsNumber(const ets_json_value& v) { return v.isNumber(); }
inline bool jsonIsBool(const ets_json_value& v) { return v.isBool(); }
inline bool jsonIsArray(const ets_json_value& v) { return v.isArray(); }
inline bool jsonIsObject(const ets_json_value& v) { return v.isObject(); }
inline bool jsonIsNull(const ets_json_value& v) { return v.isNull(); }
inline std::string jsonAsString(const ets_json_value& v) { return v.isString() ? std::get<std::string>(v.storage) : std::string(); }
inline double jsonAsNumber(const ets_json_value& v) { return v.isNumber() ? std::get<double>(v.storage) : 0.0; }
inline bool jsonAsBool(const ets_json_value& v) { return v.isBool() ? std::get<bool>(v.storage) : false; }
inline std::size_t jsonArrayLength(const ets_json_value& v) { return v.isArray() ? std::get<ets_json_value::Array>(v.storage).size() : 0; }
ETS_API ets_json_value jsonArrayGet(const ets_json_value& v, std::size_t index);
ETS_API ets_json_value jsonObjectGet(const ets_json_value& v, const std::string& key);
ETS_API std::vector<std::string> jsonObjectKeys(const ets_json_value& v);

inline ets_json JSON{};

ETS_API std::string jsonEscape(const std::string& value);

ETS_API std::string normalizePath(const std::string& path);

ETS_API std::string compilerRoot();

ETS_API std::string resolveImportPath(const std::string& importer, const std::string& specifier);

ETS_API std::string pathDirectory(const std::string& path);

ETS_API std::string resolveProjectPath(const std::string& configFile, const std::string& value);

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/ets_runtime.cpp"
#endif
