// Errores del sistema con la forma de Node: código (ENOENT), número, texto, llamada y rutas.
#pragma once
#include <cerrno>
#include <cstdlib>
#include <cstring>
#include <string>

namespace ets_node {

struct ErrorName { int number; const char* code; const char* text; };
// Los textos son los de libuv, que es quien los escribe en Node; no los de strerror.
inline const ErrorName* errorName(int number) {
    static const ErrorName names[] = {
        {ENOENT, "ENOENT", "no such file or directory"}, {EEXIST, "EEXIST", "file already exists"},
        {EACCES, "EACCES", "permission denied"}, {EPERM, "EPERM", "operation not permitted"},
        {ENOTDIR, "ENOTDIR", "not a directory"}, {EISDIR, "EISDIR", "illegal operation on a directory"},
        {ENOTEMPTY, "ENOTEMPTY", "directory not empty"}, {EINVAL, "EINVAL", "invalid argument"},
        {EBADF, "EBADF", "bad file descriptor"}, {EMFILE, "EMFILE", "too many open files"},
        {ENFILE, "ENFILE", "file table overflow"}, {ENOSPC, "ENOSPC", "no space left on device"},
        {EROFS, "EROFS", "read-only file system"}, {EXDEV, "EXDEV", "cross-device link not permitted"},
        {ELOOP, "ELOOP", "too many symbolic links encountered"}, {ENAMETOOLONG, "ENAMETOOLONG", "name too long"},
        {EBUSY, "EBUSY", "resource busy or locked"}, {EIO, "EIO", "i/o error"},
        {ETXTBSY, "ETXTBSY", "text file is busy"}, {EFBIG, "EFBIG", "file too large"},
        {EPIPE, "EPIPE", "broken pipe"}, {ENOMEM, "ENOMEM", "not enough memory"},
        {EADDRINUSE, "EADDRINUSE", "address already in use"}, {EADDRNOTAVAIL, "EADDRNOTAVAIL", "address not available"},
        {ENOEXEC, "ENOEXEC", "exec format error"}, {E2BIG, "E2BIG", "argument list too long"},
    };
    for (const auto& item : names) if (item.number == number) return &item;
    return nullptr;
}
inline std::string errorCode(int number) { const auto* name = errorName(number); return name ? name->code : "E" + std::to_string(number); }
inline std::string errorText(int number) { const auto* name = errorName(number); return name ? name->text : std::strerror(number); }

// Los campos de un NodeError en un string: código, número, llamada, ruta y mensaje.
inline std::string pack(const std::string& code, int number, const std::string& call, const std::string& path, const std::string& message) {
    return code + '\x1f' + std::to_string(-number) + '\x1f' + call + '\x1f' + path + '\x1f' + message;
}
inline std::string failure(int number, const std::string& call, const std::string& path = "", const std::string& target = "") {
    std::string message = errorCode(number) + ": " + errorText(number) + ", " + call;
    if (!path.empty()) message += " '" + path + "'";
    if (!target.empty()) message += " -> '" + target + "'";
    return pack(errorCode(number), number, call, path, message);
}
inline double toNumber(const std::string& text) { return std::strtod(text.c_str(), nullptr); }

}  // namespace ets_node
