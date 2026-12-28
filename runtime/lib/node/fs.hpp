// Sistema de ficheros de node/fs.ts: cada operación, con los errores y mensajes de Node.
// Una sola entrada, run(operación, argumentos), que usan igual la versión síncrona y la de
// promesas (fs_async.hpp). El resultado es una lista de strings, que cada función interpreta.
#pragma once
#include <algorithm>
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <dirent.h>
#include <fcntl.h>
#include <string>
#include <sys/stat.h>
#include <sys/time.h>
#include <unistd.h>
#include <vector>
#include "runtime/ets_result.hpp"
#include "runtime/lib/node/error.hpp"

namespace ets_node {

using Texts = std::vector<std::string>;
using Outcome = ets::Result<Texts>;
inline Outcome failed(const std::string& call, const std::string& path = "", const std::string& target = "") { return Outcome::failure(failure(errno, call, path, target)); }
inline Outcome done() { return Outcome::success(Texts{}); }

// El runtime declara read() y write() globales que tapan a los de POSIX.
inline ssize_t (*const fsRead)(int, void*, std::size_t) = ::read;
inline ssize_t (*const fsWrite)(int, const void*, std::size_t) = ::write;

struct Descriptor { int fd; bool owned = true; ~Descriptor() { if (owned && fd >= 0) ::close(fd); } };
inline int openFile(const std::string& path, int flags, mode_t mode = 0) { int fd; do fd = ::open(path.c_str(), flags | O_CLOEXEC, mode); while (fd < 0 && errno == EINTR); return fd; }

inline Outcome readAll(int fd) {
    std::string text;
    struct stat info{};
    if (::fstat(fd, &info) == 0 && S_ISREG(info.st_mode) && info.st_size > 0) {
        text.reserve(static_cast<std::size_t>(info.st_size));
    }
    char buffer[65536];
    for (;;) {
        const ssize_t got = fsRead(fd, buffer, sizeof(buffer));
        if (got > 0) text.append(buffer, static_cast<std::size_t>(got)); else if (got == 0) break; else if (errno != EINTR) return failed("read");
    }
    return Outcome::success(Texts{std::move(text)});
}
inline Outcome readPath(const std::string& path) { Descriptor file{openFile(path, O_RDONLY)}; return file.fd < 0 ? failed("open", path) : readAll(file.fd); }
inline Outcome writePath(const std::string& path, const std::string& data, const std::string& flag, mode_t mode) {
    int flags = O_WRONLY | O_CREAT; if (flag[0] == 'a') flags |= O_APPEND; else flags |= O_TRUNC;
    if (flag.find('x') != std::string::npos) flags |= O_EXCL;
    if (flag.find('+') != std::string::npos) flags = (flags & ~O_WRONLY) | O_RDWR;
    Descriptor file{openFile(path, flags, mode)}; if (file.fd < 0) return failed("open", path);
    for (std::size_t at = 0; at < data.size();) {
        const ssize_t sent = fsWrite(file.fd, data.data() + at, data.size() - at);
        if (sent >= 0) at += static_cast<std::size_t>(sent); else if (errno != EINTR) return failed("write");
    }
    return done();
}
inline Outcome copyPath(const std::string& from, const std::string& to, bool exclusive) {
    Descriptor source{openFile(from, O_RDONLY)}; if (source.fd < 0) return failed("copyfile", from, to);
    struct stat info{}; if (::fstat(source.fd, &info) != 0) return failed("copyfile", from, to);
    struct stat other{}; if (::stat(to.c_str(), &other) == 0 && other.st_dev == info.st_dev && other.st_ino == info.st_ino && !exclusive) return done();
    Descriptor target{openFile(to, O_WRONLY | O_CREAT | (exclusive ? O_EXCL : 0), info.st_mode & 0777)}; if (target.fd < 0) return failed("copyfile", from, to);
    if (::ftruncate(target.fd, 0) != 0 && errno != EINVAL) return failed("copyfile", from, to);
    char buffer[65536];
    for (;;) {
        const ssize_t got = fsRead(source.fd, buffer, sizeof(buffer)); if (got == 0) break;
        if (got < 0) { if (errno == EINTR) continue; return failed("copyfile", from, to); }
        for (ssize_t at = 0; at < got;) { const ssize_t sent = fsWrite(target.fd, buffer + at, static_cast<std::size_t>(got - at)); if (sent >= 0) at += sent; else if (errno != EINTR) return failed("copyfile", from, to); }
    }
    ::fchmod(target.fd, info.st_mode & 07777); return done();
}
inline Outcome makeDirectory(const std::string& path, bool recursive, mode_t mode) {
    if (::mkdir(path.c_str(), mode) == 0) return done();
    const int problem = errno; struct stat info{};
    if (!recursive) return failed("mkdir", path);
    if (problem == EEXIST) { if (::stat(path.c_str(), &info) == 0 && S_ISDIR(info.st_mode)) return done(); errno = EEXIST; return failed("mkdir", path); }
    if (problem != ENOENT) { errno = problem; return failed("mkdir", path); }
    std::size_t end = path.size(); while (end > 0 && path[end - 1] == '/') --end; while (end > 0 && path[end - 1] != '/') --end;
    if (end <= 1) { errno = problem; return failed("mkdir", path); }
    Outcome parent = makeDirectory(path.substr(0, end - 1), true, mode); if (!parent.isOk()) { if (::stat(path.substr(0, end - 1).c_str(), &info) == 0 && !S_ISDIR(info.st_mode)) { errno = ENOTDIR; return failed("mkdir", path); } return parent; }
    if (::mkdir(path.c_str(), mode) == 0 || errno == EEXIST) return done();
    return failed("mkdir", path);
}
inline std::string kindOf(mode_t mode) { return S_ISREG(mode) ? "file" : S_ISDIR(mode) ? "dir" : S_ISLNK(mode) ? "link" : S_ISFIFO(mode) ? "fifo" : S_ISSOCK(mode) ? "socket" : S_ISCHR(mode) ? "char" : "block"; }
inline std::string joinPath(const std::string& base, const std::string& name) { return base.empty() ? name : base.back() == '/' ? base + name : base + "/" + name; }
struct Entry { std::string name, kind; };
// Las entradas, en el orden de libuv: por el valor de sus bytes.
inline bool listDirectory(const std::string& path, std::vector<Entry>& entries) {
    DIR* directory = ::opendir(path.c_str()); if (!directory) return false;
    while (const dirent* item = ::readdir(directory)) {
        const std::string name = item->d_name; if (name == "." || name == "..") continue;
        std::string kind;
        switch (item->d_type) { case DT_REG: kind = "file"; break; case DT_DIR: kind = "dir"; break; case DT_LNK: kind = "link"; break; case DT_FIFO: kind = "fifo"; break; case DT_SOCK: kind = "socket"; break; case DT_CHR: kind = "char"; break; case DT_BLK: kind = "block"; break; default: { struct stat info{}; if (::lstat(joinPath(path, name).c_str(), &info) == 0) kind = kindOf(info.st_mode); } }
        entries.push_back({name, kind});
    }
    ::closedir(directory); std::sort(entries.begin(), entries.end(), [](const Entry& a, const Entry& b) { return a.name < b.name; }); return true;
}
// Con recursive, por niveles, como Node. typed: nombre, carpeta y tipo de cada entrada.
inline Outcome readDirectory(const std::string& path, bool recursive, bool typed) {
    Texts result; std::vector<std::string> pending{""};
    for (std::size_t at = 0; at < pending.size(); ++at) {
        const std::string relative = pending[at]; const std::string folder = relative.empty() ? path : joinPath(path, relative);
        std::vector<Entry> entries; if (!listDirectory(folder, entries)) return failed("scandir", folder);
        for (const auto& entry : entries) {
            const std::string inner = joinPath(relative, entry.name);
            if (typed) { result.push_back(entry.name); result.push_back(folder); result.push_back(entry.kind); } else result.push_back(inner);
            if (recursive && entry.kind == "dir") pending.push_back(inner);
        }
    }
    return Outcome::success(std::move(result));
}
inline Outcome removeTree(const std::string& path) {
    struct stat info{}; if (::lstat(path.c_str(), &info) != 0) return errno == ENOENT ? done() : failed("rm", path);
    if (!S_ISDIR(info.st_mode)) return ::unlink(path.c_str()) == 0 || errno == ENOENT ? done() : failed("rm", path);
    std::vector<Entry> entries; if (!listDirectory(path, entries)) return failed("rm", path);
    for (const auto& entry : entries) { Outcome inner = removeTree(joinPath(path, entry.name)); if (!inner.isOk()) return inner; }
    return ::rmdir(path.c_str()) == 0 || errno == ENOENT ? done() : failed("rm", path);
}
inline Outcome removePath(const std::string& path, bool recursive, bool force) {
    struct stat info{};
    if (::lstat(path.c_str(), &info) != 0) return force && errno == ENOENT ? done() : failed("lstat", path);
    if (S_ISDIR(info.st_mode) && !recursive) return Outcome::failure(pack("ERR_FS_EISDIR", -EISDIR, "rm", path, "Path is a directory: rm returned EISDIR (is a directory) " + path));
    return removeTree(path);
}
inline Outcome copyTree(const std::string& from, const std::string& to, bool recursive, bool force) {
    struct stat info{}; if (::lstat(from.c_str(), &info) != 0) return failed("lstat", from);
    if (S_ISDIR(info.st_mode)) {
        if (!recursive) return Outcome::failure(pack("ERR_FS_EISDIR", -EISDIR, "cp", from, "Recursive option not enabled, cannot copy a directory: cp returned EISDIR (" + from + " is a directory (not copied)) " + from));
        Outcome made = makeDirectory(to, true, 0777); if (!made.isOk()) return made;
        std::vector<Entry> entries; if (!listDirectory(from, entries)) return failed("scandir", from);
        for (const auto& entry : entries) { Outcome inner = copyTree(joinPath(from, entry.name), joinPath(to, entry.name), true, force); if (!inner.isOk()) return inner; }
        return done();
    }
    struct stat target{}; const bool exists = ::lstat(to.c_str(), &target) == 0; if (exists && !force) return done();
    const auto slash = to.rfind('/'); if (slash != std::string::npos && slash > 0) { Outcome made = makeDirectory(to.substr(0, slash), true, 0777); if (!made.isOk()) return made; }
    if (S_ISLNK(info.st_mode)) {
        char link[PATH_MAX]; const ssize_t size = ::readlink(from.c_str(), link, sizeof(link) - 1); if (size < 0) return failed("readlink", from);
        if (exists) ::unlink(to.c_str());
        return ::symlink(std::string(link, static_cast<std::size_t>(size)).c_str(), to.c_str()) == 0 ? done() : failed("symlink", link, to);
    }
    return copyPath(from, to, false);
}
inline std::string number(double value) { char text[40]; std::snprintf(text, sizeof(text), "%.17g", value); return text; }
inline std::string milliseconds(const timespec& time) { return number(static_cast<double>(time.tv_sec) * 1000.0 + static_cast<double>(time.tv_nsec) / 1e6); }
inline Outcome statPath(const std::string& path, bool follow) {
    struct stat info{}; if ((follow ? ::stat(path.c_str(), &info) : ::lstat(path.c_str(), &info)) != 0) return failed(follow ? "stat" : "lstat", path);
#if defined(__APPLE__)
    const timespec accessed = info.st_atimespec, modified = info.st_mtimespec, changed = info.st_ctimespec;
#else
    const timespec accessed = info.st_atim, modified = info.st_mtim, changed = info.st_ctim;
#endif
    return Outcome::success(Texts{kindOf(info.st_mode), number(static_cast<double>(info.st_size)), number(info.st_mode), milliseconds(accessed), milliseconds(modified), milliseconds(changed),
        number(static_cast<double>(info.st_ino)), number(static_cast<double>(info.st_nlink)), number(info.st_uid), number(info.st_gid), number(static_cast<double>(info.st_dev))});
}
inline Outcome realPath(const std::string& path) {
    char resolved[PATH_MAX]; if (::realpath(path.c_str(), resolved)) return Outcome::success(Texts{resolved});
    // Node recorre la ruta y falla en el lstat del primer tramo que no existe.
    if (errno == ENOENT) {
        std::string whole = path; if (path.empty() || path[0] != '/') { char here[PATH_MAX]; if (::getcwd(here, sizeof(here))) whole = joinPath(here, path); }
        for (std::size_t at = 1; at <= whole.size(); ++at) if (at == whole.size() || whole[at] == '/') { struct stat info{}; const std::string part = whole.substr(0, at); if (::lstat(part.c_str(), &info) != 0 && errno == ENOENT) return failed("lstat", part); }
        errno = ENOENT;
    }
    return failed("lstat", path);
}

inline Outcome run(const std::string& operation, const Texts& args) {
    const auto flag = [&](std::size_t at) { return at < args.size() && args[at] == "true"; };
    const auto mode = [&](std::size_t at) { return static_cast<mode_t>(std::strtol(args[at].c_str(), nullptr, 10)); };
    const std::string& path = args[0];
    if (operation == "read") return readPath(path);
    if (operation == "readFd") return readAll(static_cast<int>(mode(0)));
    if (operation == "write") return writePath(path, args[1], args[2], mode(3));
    if (operation == "copy") return copyPath(path, args[1], flag(2));
    if (operation == "mkdir") return makeDirectory(path, flag(1), mode(2));
    if (operation == "readdir") return readDirectory(path, flag(1), flag(2));
    if (operation == "rm") return removePath(path, flag(1), flag(2));
    if (operation == "cp") return copyTree(path, args[1], flag(2), flag(3));
    if (operation == "stat") return statPath(path, true);
    if (operation == "lstat") return statPath(path, false);
    if (operation == "realpath") return realPath(path);
    if (operation == "rename") return ::rename(path.c_str(), args[1].c_str()) == 0 ? done() : failed("rename", path, args[1]);
    if (operation == "unlink") return ::unlink(path.c_str()) == 0 ? done() : failed("unlink", path);
    if (operation == "rmdir") return ::rmdir(path.c_str()) == 0 ? done() : failed("rmdir", path);
    if (operation == "access") return ::access(path.c_str(), static_cast<int>(mode(1))) == 0 ? done() : failed("access", path);
    if (operation == "chmod") return ::chmod(path.c_str(), mode(1)) == 0 ? done() : failed("chmod", path);
    if (operation == "symlink") return ::symlink(path.c_str(), args[1].c_str()) == 0 ? done() : failed("symlink", path, args[1]);
    if (operation == "readlink") { char link[PATH_MAX]; const ssize_t size = ::readlink(path.c_str(), link, sizeof(link)); return size < 0 ? failed("readlink", path) : Outcome::success(Texts{std::string(link, static_cast<std::size_t>(size))}); }
    if (operation == "mkdtemp") { std::string made = path + "XXXXXX"; return ::mkdtemp(made.data()) ? Outcome::success(Texts{made}) : failed("mkdtemp", path + "XXXXXX"); }
    if (operation == "truncate") { Descriptor file{openFile(path, O_RDWR)}; if (file.fd < 0) return failed("open", path); return ::ftruncate(file.fd, static_cast<off_t>(std::strtod(args[1].c_str(), nullptr))) == 0 ? done() : failed("ftruncate"); }
    if (operation == "utimes") {
        timespec times[2]; for (int k = 0; k < 2; ++k) { const double seconds = std::strtod(args[static_cast<std::size_t>(k) + 1].c_str(), nullptr); times[k].tv_sec = static_cast<time_t>(seconds); times[k].tv_nsec = static_cast<long>((seconds - static_cast<double>(times[k].tv_sec)) * 1e9); }
        return ::utimensat(AT_FDCWD, path.c_str(), times, 0) == 0 ? done() : failed("utime", path);
    }
    if (operation == "open") {
        const std::string& f = args[1];
        int flags = O_RDONLY;
        if (f == "r+") flags = O_RDWR;
        else if (f == "w") flags = O_WRONLY | O_CREAT | O_TRUNC;
        else if (f == "wx") flags = O_WRONLY | O_CREAT | O_TRUNC | O_EXCL;
        else if (f == "w+") flags = O_RDWR | O_CREAT | O_TRUNC;
        else if (f == "a") flags = O_WRONLY | O_CREAT | O_APPEND;
        else if (f == "ax") flags = O_WRONLY | O_CREAT | O_APPEND | O_EXCL;
        else if (f == "a+") flags = O_RDWR | O_CREAT | O_APPEND;
        const int fd = openFile(path, flags, mode(2));
        return fd < 0 ? failed("open", path) : Outcome::success(Texts{number(static_cast<double>(fd))});
    }
    if (operation == "close") {
        const int fd = static_cast<int>(mode(0));
        return ::close(fd) == 0 ? done() : failed("close");
    }
    if (operation == "readSlice") {
        const int fd = static_cast<int>(mode(0));
        const std::size_t length = static_cast<std::size_t>(std::strtod(args[1].c_str(), nullptr));
        const long long pos = static_cast<long long>(std::strtod(args[2].c_str(), nullptr));
        std::string buf(length, '\0');
        ssize_t got = 0;
        do {
            got = pos >= 0 ? ::pread(fd, buf.data(), length, static_cast<off_t>(pos)) : fsRead(fd, buf.data(), length);
        } while (got < 0 && errno == EINTR);
        if (got < 0) return failed("read");
        buf.resize(static_cast<std::size_t>(got));
        return Outcome::success(Texts{std::move(buf)});
    }
    if (operation == "writeSlice") {
        const int fd = static_cast<int>(mode(0));
        const std::string& data = args[1];
        const long long pos = static_cast<long long>(std::strtod(args[2].c_str(), nullptr));
        ssize_t sent = 0;
        do {
            sent = pos >= 0 ? ::pwrite(fd, data.data(), data.size(), static_cast<off_t>(pos)) : fsWrite(fd, data.data(), data.size());
        } while (sent < 0 && errno == EINTR);
        if (sent < 0) return failed("write");
        return Outcome::success(Texts{number(static_cast<double>(sent))});
    }
    errno = EINVAL; return failed(operation, path);
}
inline bool exists(std::string path) { return ::access(path.c_str(), F_OK) == 0; }

}  // namespace ets_node
