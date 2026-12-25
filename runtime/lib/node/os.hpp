// Datos del sistema para node/os.ts.
#pragma once
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <pwd.h>
#include <string>
#include <sys/utsname.h>
#include <thread>
#include <unistd.h>
#include <vector>
#if defined(__APPLE__)
#include <mach/mach.h>
#include <sys/sysctl.h>
#include <sys/time.h>
#endif
#include "runtime/lib/node/env.hpp"

namespace ets_node {

inline utsname systemName() { utsname name{}; ::uname(&name); return name; }
inline std::string osType() { return systemName().sysname; }
inline std::string osRelease() { return systemName().release; }
inline std::string osVersion() { return systemName().version; }
inline std::string osMachine() { return systemName().machine; }
inline std::string osHostname() { char name[256] = {}; return ::gethostname(name, sizeof(name) - 1) == 0 ? name : ""; }
inline std::string osHome() { const char* home = std::getenv("HOME"); if (home) return home; const passwd* user = ::getpwuid(::getuid()); return user && user->pw_dir ? user->pw_dir : "/"; }
// nombre, carpeta y shell del usuario.
inline std::vector<std::string> osUser() { const passwd* user = ::getpwuid(::geteuid()); if (!user) return {"", osHome(), ""}; return {user->pw_name, user->pw_dir, user->pw_shell}; }
inline double osUid() { return ::geteuid(); }
inline double osGid() { return ::getegid(); }
inline double osParallelism() { const unsigned count = std::thread::hardware_concurrency(); return count == 0 ? 1 : count; }
// Un campo de /proc/meminfo en bytes.
inline double memoryField(const std::string& field) {
    std::ifstream file("/proc/meminfo"); std::string name; double value = 0; std::string rest;
    while (file >> name >> value) { std::getline(file, rest); if (name == field + ":") return value * 1024; }
    return 0;
}
inline double osTotalMemory() {
#if defined(__APPLE__)
    std::uint64_t bytes = 0; std::size_t size = sizeof(bytes); ::sysctlbyname("hw.memsize", &bytes, &size, nullptr, 0); return static_cast<double>(bytes);
#else
    return memoryField("MemTotal");
#endif
}
inline double osFreeMemory() {
#if defined(__APPLE__)
    vm_statistics_data_t info; mach_msg_type_number_t count = HOST_VM_INFO_COUNT;
    if (::host_statistics(::mach_host_self(), HOST_VM_INFO, reinterpret_cast<host_info_t>(&info), &count) != KERN_SUCCESS) return 0;
    return static_cast<double>(info.free_count) * static_cast<double>(::sysconf(_SC_PAGESIZE));
#else
    return memoryField("MemAvailable");
#endif
}
inline double osUptime() {
#if defined(__APPLE__)
    timeval boot{}; std::size_t size = sizeof(boot); timeval now{}; ::sysctlbyname("kern.boottime", &boot, &size, nullptr, 0); ::gettimeofday(&now, nullptr); return static_cast<double>(now.tv_sec - boot.tv_sec);
#else
    std::ifstream file("/proc/uptime"); double seconds = 0; file >> seconds; return seconds;
#endif
}
inline std::vector<double> osLoad() { double load[3] = {0, 0, 0}; ::getloadavg(load, 3); return {load[0], load[1], load[2]}; }

}  // namespace ets_node
