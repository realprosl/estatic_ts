// spawnSync de node/child_process.ts: el del runtime, con cwd, env y stdio, y los errores de Node.
#pragma once
#include <csignal>
#include <iostream>
#include <string>
#include <vector>
#include "runtime/lib/child_process.hpp"
#include "runtime/lib/node/error.hpp"

namespace ets_node {

inline std::string signalName(int number) {
    static const struct { int number; const char* name; } names[] = {
        {SIGHUP, "SIGHUP"}, {SIGINT, "SIGINT"}, {SIGQUIT, "SIGQUIT"}, {SIGILL, "SIGILL"}, {SIGTRAP, "SIGTRAP"}, {SIGABRT, "SIGABRT"}, {SIGBUS, "SIGBUS"},
        {SIGFPE, "SIGFPE"}, {SIGKILL, "SIGKILL"}, {SIGUSR1, "SIGUSR1"}, {SIGSEGV, "SIGSEGV"}, {SIGUSR2, "SIGUSR2"}, {SIGPIPE, "SIGPIPE"}, {SIGALRM, "SIGALRM"}, {SIGTERM, "SIGTERM"},
    };
    for (const auto& item : names) if (item.number == number) return item.name;
    return "SIG" + std::to_string(number);
}
// settings: cwd, "true" si hay env, stdin, stdout, stderr y las variables. Devuelve estado
// ("" si no hay), stdout, stderr, señal ("" si no hay) y el error empaquetado.
inline std::vector<std::string> spawnSync(std::string command, std::vector<std::string> args, std::string input, std::vector<std::string> settings) {
    ets_child_process_lib::SpawnSettings options; options.cwd = settings[0]; options.ownEnv = settings[1] == "true";
    for (int k = 0; k < 3; ++k) options.stdio[k] = settings[static_cast<std::size_t>(k) + 2];
    options.env.assign(settings.begin() + 5, settings.end());
    // Lo que el programa tenga escrito sin vaciar sale antes que lo del proceso, como en Node.
    std::cout.flush(); std::cerr.flush();
    auto parts = ets_child_process_lib::spawnSyncWith(command, std::move(args), std::move(input), options);
    const int problem = parts.size() > 5 ? std::atoi(parts[5].c_str()) : 0; const int signal = parts.size() > 4 ? std::atoi(parts[4].c_str()) : 0;
    if (parts[3].empty()) return {signal ? "" : parts[0], parts[1], parts[2], signal ? signalName(signal) : "", ""};
    return {"", "", "", "", pack(errorCode(problem), problem, "spawnSync " + command, command, "spawnSync " + command + " " + errorCode(problem))};
}
inline void writeError(std::string text) { std::cerr << text << std::flush; }

}  // namespace ets_node
