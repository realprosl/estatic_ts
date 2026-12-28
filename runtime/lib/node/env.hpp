// Entorno, argumentos y código de salida para node/env.ts. Sin libuv.
#pragma once
#include <cerrno>
#include <chrono>
#include <climits>
#include <csignal>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <string>
#include <vector>
#include <unistd.h>
#include "runtime/ets_core.hpp"

namespace ets_node {

inline bool hasEnv(std::string name) { return std::getenv(name.c_str()) != nullptr; }
inline std::string getEnv(std::string name) { const char* value = std::getenv(name.c_str()); return value ? value : ""; }
inline void setEnv(std::string name, std::string value) { ::setenv(name.c_str(), value.c_str(), 1); }
inline void unsetEnv(std::string name) { ::unsetenv(name.c_str()); }

inline std::string executable() {
    char path[PATH_MAX];
#if defined(__linux__)
    const ssize_t size = ::readlink("/proc/self/exe", path, sizeof(path));
    if (size > 0 && size < static_cast<ssize_t>(sizeof(path))) return std::string(path, static_cast<std::size_t>(size));
#endif
    const std::string first = ets::processArgv().empty() ? std::string() : ets::processArgv()[0];
    return ::realpath(first.c_str(), path) ? std::string(path) : first;
}
// argv[0] y argv[1] son el programa, como en un ejecutable hecho con Node; los argumentos empiezan en argv[2].
inline std::vector<std::string> nodeArgv() { return ets::processArgv(); }

inline double parentPid() { return static_cast<double>(::getppid()); }
inline std::string arch() {
#if defined(__x86_64__)
    return "x64";
#elif defined(__aarch64__)
    return "arm64";
#elif defined(__i386__)
    return "ia32";
#elif defined(__arm__)
    return "arm";
#else
    return "unknown";
#endif
}
inline const std::chrono::steady_clock::time_point processStart = std::chrono::steady_clock::now();
inline double uptime() { return std::chrono::duration<double>(std::chrono::steady_clock::now() - processStart).count(); }

// process.exitCode: el código con que sale el programa si termina por sí solo.
inline int& pendingExit() { static int code = 0; return code; }
#if defined(__linux__)
inline void applyExit(int status, void*) { std::cout.flush(); std::fflush(nullptr); if (status == 0 && pendingExit() != 0) ::_exit(pendingExit()); }
#else
inline void applyExit() { std::cout.flush(); std::fflush(nullptr); if (pendingExit() != 0) ::_exit(pendingExit()); }
#endif
inline void setExitCode(double code) {
    static bool registered = false; pendingExit() = static_cast<int>(code) & 255;
    if (registered) return;
    registered = true;
#if defined(__linux__)
    ::on_exit(applyExit, nullptr);
#else
    std::atexit(applyExit);
#endif
}
inline double exitCode() { return pendingExit(); }
inline void exitNow(double code) { pendingExit() = 0; exitProcess(code); }

inline int chdirDir(const std::string& dir) {
    return ::chdir(dir.c_str()) == 0 ? 0 : errno;
}

inline int killPid(double pid, double sig) {
    return ::kill(static_cast<pid_t>(pid), static_cast<int>(sig)) == 0 ? 0 : errno;
}

inline double rssBytes() {
#if defined(__linux__)
    FILE* f = std::fopen("/proc/self/statm", "r");
    if (!f) return 0.0;
    long pages = 0, resident = 0;
    const int n = std::fscanf(f, "%ld %ld", &pages, &resident);
    std::fclose(f);
    if (n == 2 && resident > 0) {
        return static_cast<double>(resident) * static_cast<double>(::sysconf(_SC_PAGESIZE));
    }
#endif
    return 0.0;
}

}  // namespace ets_node

