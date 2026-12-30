// Soporte en C++ de estatic:child_process (#292): spawn async del runtime
// (runtime/ets_child_process.hpp, libuv) y spawnSync/execSync con POSIX.
#pragma once
#include <cerrno>
#include <cstring>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <string>
#include <sys/wait.h>
#include <unistd.h>
#include <vector>
#include "runtime/ets_child_process.hpp"

extern char** environ;

namespace ets_child_process_lib {

// El runtime declara un write() global (print sin salto) que tapa al de POSIX.
inline ssize_t (*const posixWrite)(int, const void*, std::size_t) = ::write;
inline ssize_t (*const posixRead)(int, void*, std::size_t) = ::read;

inline ets::ChildProcess spawn(std::string command, std::vector<std::string> args) { return ets::child_process.spawn(command, args); }

// Lo que se puede cambiar del proceso: carpeta, entorno (NAME=valor; solo si ownEnv) y a dónde
// van stdin/stdout/stderr ("pipe", "inherit" o "ignore").
struct SpawnSettings { std::string cwd; bool ownEnv = false; std::vector<std::string> env; std::string stdio[3] = {"pipe", "pipe", "pipe"}; };

// Resultado de spawnSync en un vector plano: [status, stdout, stderr, error] y, detrás, la señal
// que lo mató y el errno si no arrancó ("0" si no).
// status es el código de salida (128 + señal si murió por una señal) o -1 si
// no se pudo lanzar; error explica por qué.
inline bool makeCloexecPipe(int fds[2]) {
#if defined(__linux__)
    return ::pipe2(fds, O_CLOEXEC) == 0;
#else
    if (::pipe(fds) != 0) return false;
    ::fcntl(fds[0], F_SETFD, FD_CLOEXEC);
    ::fcntl(fds[1], F_SETFD, FD_CLOEXEC);
    return true;
#endif
}

inline std::vector<std::string> spawnSyncWith(std::string command, std::vector<std::string> args, std::string input, const SpawnSettings& settings) {
    int in[2] = {-1, -1}, out[2] = {-1, -1}, err[2] = {-1, -1}, launch[2] = {-1, -1};
    auto closeAll = [&]() {
        for (int fd : {in[0], in[1], out[0], out[1], err[0], err[1], launch[0], launch[1]}) {
            if (fd >= 0) ::close(fd);
        }
    };
    if (!makeCloexecPipe(in) || !makeCloexecPipe(out) || !makeCloexecPipe(err) || !makeCloexecPipe(launch)) {
        const int e = errno; closeAll();
        return {"-1", "", "", std::string("pipe: ") + std::strerror(e)};
    }
    const pid_t child = ::fork();
    if (child < 0) {
        const int e = errno; closeAll();
        return {"-1", "", "", std::string("fork: ") + std::strerror(e)};
    }
    if (child == 0) {
        ::signal(SIGPIPE, SIG_DFL);
        const int ends[3] = {in[0], out[1], err[1]};
        for (int k = 0; k < 3; ++k) {
            if (settings.stdio[k] == "pipe") ::dup2(ends[k], k);
            else if (settings.stdio[k] == "ignore") { const int none = ::open("/dev/null", O_RDWR); if (none >= 0 && none != k) { ::dup2(none, k); ::close(none); } }
        }
        ::close(in[0]); ::close(in[1]); ::close(out[0]); ::close(out[1]); ::close(err[0]); ::close(err[1]); ::close(launch[0]);
        std::vector<char*> argv; argv.push_back(command.data());
        for (auto& arg : args) argv.push_back(arg.data());
        argv.push_back(nullptr);
        std::vector<char*> environment; std::vector<std::string> variables = settings.env;
        if (settings.ownEnv) { for (auto& item : variables) environment.push_back(item.data()); environment.push_back(nullptr); environ = environment.data(); }
        if (settings.cwd.empty() || ::chdir(settings.cwd.c_str()) == 0) ::execvp(command.c_str(), argv.data());
        const int code = errno; (void)!posixWrite(launch[1], &code, sizeof(code)); ::_exit(127);
    }
    ::close(in[0]); ::close(out[1]); ::close(err[1]); ::close(launch[1]);
    int launchError = 0;
    const bool failed = posixRead(launch[0], &launchError, sizeof(launchError)) == static_cast<ssize_t>(sizeof(launchError));
    ::close(launch[0]);
    auto prevSigpipe = ::signal(SIGPIPE, SIG_IGN);
    std::size_t written = 0;
    if (input.empty()) {
        ::close(in[1]); in[1] = -1;
    } else {
        const int flags = ::fcntl(in[1], F_GETFL, 0);
        if (flags >= 0) ::fcntl(in[1], F_SETFL, flags | O_NONBLOCK);
    }
    std::string stdoutText, stderrText; char buffer[65536];
    bool outOpen = true, errOpen = true;
    while (outOpen || errOpen || in[1] >= 0) {
        pollfd fds[3]; int count = 0; int outAt = -1, errAt = -1, inAt = -1;
        if (outOpen) { fds[count] = {out[0], POLLIN, 0}; outAt = count++; }
        if (errOpen) { fds[count] = {err[0], POLLIN, 0}; errAt = count++; }
        if (in[1] >= 0) { fds[count] = {in[1], POLLOUT, 0}; inAt = count++; }
        if (::poll(fds, count, -1) < 0) { if (errno == EINTR) continue; break; }
        if (inAt >= 0 && fds[inAt].revents) {
            if ((fds[inAt].revents & (POLLERR | POLLHUP | POLLNVAL)) && !(fds[inAt].revents & POLLOUT)) {
                ::close(in[1]); in[1] = -1;
            } else {
                const ssize_t sent = posixWrite(in[1], input.data() + written, input.size() - written);
                if (sent > 0) {
                    written += static_cast<std::size_t>(sent);
                    if (written >= input.size()) { ::close(in[1]); in[1] = -1; }
                } else if (sent < 0 && (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR)) {
                    // Esperar al siguiente POLLOUT mientras leemos stdout/stderr del hijo.
                } else {
                    ::close(in[1]); in[1] = -1;
                }
            }
        }
        if (outAt >= 0 && fds[outAt].revents) {
            const ssize_t got = posixRead(out[0], buffer, sizeof(buffer));
            if (got > 0) stdoutText.append(buffer, static_cast<std::size_t>(got));
            else if (got < 0 && errno == EINTR) {}
            else outOpen = false;
        }
        if (errAt >= 0 && fds[errAt].revents) {
            const ssize_t got = posixRead(err[0], buffer, sizeof(buffer));
            if (got > 0) stderrText.append(buffer, static_cast<std::size_t>(got));
            else if (got < 0 && errno == EINTR) {}
            else errOpen = false;
        }
    }
    ::close(out[0]); ::close(err[0]); if (in[1] >= 0) ::close(in[1]);
    ::signal(SIGPIPE, prevSigpipe);
    int status = 0; while (::waitpid(child, &status, 0) < 0 && errno == EINTR) {}
    if (failed) return {"-1", "", "", "spawn " + command + ": " + std::strerror(launchError), "0", std::to_string(launchError)};
    const int code = WIFEXITED(status) ? WEXITSTATUS(status) : WIFSIGNALED(status) ? 128 + WTERMSIG(status) : -1;
    return {std::to_string(code), stdoutText, stderrText, "", std::to_string(WIFSIGNALED(status) ? WTERMSIG(status) : 0), "0"};
}
inline std::vector<std::string> spawnSync(std::string command, std::vector<std::string> args, std::string input) { return spawnSyncWith(std::move(command), std::move(args), std::move(input), SpawnSettings{}); }

}  // namespace ets_child_process_lib
