#pragma once
// Node-familiar process streams and child_process.spawn for the ETS dialect.
// Uses the program's shared libuv loop. The minimal API exposes UTF-8 string
// chunks and intentionally omits Buffer/options/shell/backpressure tuning.

#include <atomic>
#include <algorithm>
#include <cerrno>
#include <climits>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <functional>
#include <type_traits>
#include <memory>
#include <string>
#include <utility>
#include <vector>
#include <uv.h>
#ifdef _WIN32
#include <io.h>
#else
#include <sys/syscall.h>
#include <unistd.h>
#endif

// Use the OS descriptor syscall directly on POSIX so the Estatic global
// `write(...)` helper cannot shadow the raw descriptor operation.
namespace ets { namespace child_process_detail {
#ifdef _WIN32
inline int nativeFileWrite(int fd, const void* data, std::size_t size) { return ::_write(fd, data, static_cast<unsigned int>(std::min(size, static_cast<std::size_t>(UINT_MAX)))); }
#else
inline ssize_t nativeFileWrite(int fd, const void* data, std::size_t size) { return static_cast<ssize_t>(::syscall(SYS_write, fd, data, size)); }
#endif
} }

#include "runtime/ets_core.hpp"
#include "runtime/ets_async.hpp"
#include "runtime/ets_event_loop.hpp"

namespace ets {
namespace child_process_detail {
inline std::atomic<int>& activeIoCount() { static std::atomic<int> count{0}; return count; }
inline uv_loop_t* loop() { return defaultEventLoop.raw_loop(); }
inline void retainIo() { activeIoCount().fetch_add(1, std::memory_order_relaxed); }
inline void releaseIo() { activeIoCount().fetch_sub(1, std::memory_order_relaxed); }

struct ReadableState : std::enable_shared_from_this<ReadableState> {
    uv_pipe_t* pipe = nullptr;
    uv_stream_t* stream = nullptr;
    uv_handle_t* handle = nullptr;
    int regularFd = -1;
    std::vector<std::function<void(std::string)>> dataCallbacks;
    std::vector<std::function<void()>> endCallbacks;
    std::function<void()> closedCallback;
    bool started = false, ended = false, counted = false;
    void closeRegularFd() {
        if (regularFd < 0) return;
#ifdef _WIN32
        ::_close(regularFd);
#else
        ::close(regularFd);
#endif
        regularFd = -1;
    }
    ~ReadableState() { closeRegularFd(); }
    struct FileReadRequest { uv_fs_t request{}; std::shared_ptr<ReadableState> owner; char buffer[4096]{}; };
    void readRegularNext() {
        if (regularFd < 0 || ended) return;
        auto* item = new FileReadRequest(); item->owner = shared_from_this(); item->request.data = item;
        uv_buf_t buffer = uv_buf_init(item->buffer, static_cast<unsigned int>(sizeof(item->buffer)));
        const int status = uv_fs_read(loop(), &item->request, regularFd, &buffer, 1, -1, [](uv_fs_t* request) {
            auto* item = static_cast<FileReadRequest*>(request->data); auto state = item->owner; const auto count = request->result;
            uv_fs_req_cleanup(request);
            if (count > 0) {
                const std::string chunk(item->buffer, static_cast<std::size_t>(count)); const auto callbacks = state->dataCallbacks;
                delete item; for (const auto& callback : callbacks) if (callback) callback(chunk); state->readRegularNext(); return;
            }
            delete item; state->ended = true;
            if (count == 0) { const auto callbacks = state->endCallbacks; for (const auto& callback : callbacks) if (callback) callback(); }
            state->close();
        });
        if (status < 0) { uv_fs_req_cleanup(&item->request); delete item; ended = true; close(); }
    }
    static std::shared_ptr<ReadableState> from(uv_stream_t* stream) { return *static_cast<std::shared_ptr<ReadableState>*>(stream->data); }
    static void allocate(uv_handle_t*, std::size_t suggested, uv_buf_t* buffer) {
        const std::size_t size = suggested == 0 ? 4096 : suggested;
        char* storage = static_cast<char*>(std::malloc(size));
        *buffer = uv_buf_init(storage, static_cast<unsigned int>(storage ? size : 0));
    }
    static void read(uv_stream_t* stream, ssize_t count, const uv_buf_t* buffer) {
        auto state = from(stream);
        if (count > 0) {
            const std::string chunk(buffer->base, static_cast<std::size_t>(count));
            const auto callbacks = state->dataCallbacks;
            for (const auto& callback : callbacks) if (callback) callback(chunk);
        }
        if (buffer->base) std::free(buffer->base);
        if (count == UV_EOF) {
            state->ended = true;
            const auto callbacks = state->endCallbacks;
            for (const auto& callback : callbacks) if (callback) callback();
            state->close();
        } else if (count < 0) {
            state->ended = true;
            state->close();
        }
    }
    void start() {
        if (started || ended) return;
        started = true;
        if (regularFd >= 0) { counted = true; retainIo(); readRegularNext(); return; }
        if (!stream) { ended = true; return; }
        counted = true; retainIo();
        if (uv_read_start(stream, allocate, read) != 0) { ended = true; close(); }
    }
    void close() {
        if (regularFd >= 0) {
            closeRegularFd();
            if (counted) { counted = false; releaseIo(); }
            dataCallbacks.clear(); endCallbacks.clear();
            auto cb = std::move(closedCallback); closedCallback = nullptr;
            if (cb) cb();
            return;
        }
        if (!handle || uv_is_closing(handle)) return;
        uv_read_stop(stream);
        uv_close(handle, [](uv_handle_t* handle) {
            auto* owner = static_cast<std::shared_ptr<ReadableState>*>(handle->data);
            auto state = *owner; const uv_handle_type type = uv_handle_get_type(handle);
            handle->data = nullptr; delete owner;
            if (type == UV_TTY) delete reinterpret_cast<uv_tty_t*>(handle); else delete reinterpret_cast<uv_pipe_t*>(handle);
            state->pipe = nullptr; state->stream = nullptr; state->handle = nullptr;
            if (state->counted) { state->counted = false; releaseIo(); }
            state->dataCallbacks.clear(); state->endCallbacks.clear();
            auto cb = std::move(state->closedCallback); state->closedCallback = nullptr;
            if (cb) cb();
        });
    }
};

struct WritableState : std::enable_shared_from_this<WritableState> {
    uv_pipe_t* pipe = nullptr;
    uv_stream_t* stream = nullptr;
    uv_handle_t* handle = nullptr;
    int regularFd = -1;
    std::function<void()> closedCallback;
    bool ending = false, closing = false, shutdownOnEnd = true;
    unsigned pendingWrites = 0;
    static std::shared_ptr<WritableState> from(uv_stream_t* stream) { return *static_cast<std::shared_ptr<WritableState>*>(stream->data); }
    void closeRegularFd() {
        if (regularFd < 0) return;
#ifdef _WIN32
        ::_close(regularFd);
#else
        ::close(regularFd);
#endif
        regularFd = -1;
    }
    ~WritableState() { closeRegularFd(); }
    bool writeRegular(const std::string& contents) {
        std::size_t offset = 0;
        while (offset < contents.size()) {
            const auto count = nativeFileWrite(regularFd, contents.data() + offset, contents.size() - offset);
            if (count < 0) { if (errno == EINTR) continue; return false; }
            if (count == 0) return false;
            offset += static_cast<std::size_t>(count);
        }
        return true;
    }
    struct WriteRequest { uv_write_t request{}; std::string contents; std::shared_ptr<WritableState> owner; };
    static void written(uv_write_t* request, int) {
        auto* item = static_cast<WriteRequest*>(request->data); auto state = item->owner;
        if (state->pendingWrites > 0) state->pendingWrites--;
        delete item;
        if (state->ending && !state->shutdownOnEnd && state->pendingWrites == 0) state->close();
        releaseIo();
    }
    bool write(std::string contents) {
        if (ending || closing) return false;
        if (regularFd >= 0) return writeRegular(contents);
        if (!stream || contents.size() > static_cast<std::size_t>(UINT_MAX)) return false;
        auto* item = new WriteRequest(); item->contents = std::move(contents); item->owner = shared_from_this(); item->request.data = item;
        uv_buf_t buffer = uv_buf_init(item->contents.data(), static_cast<unsigned int>(item->contents.size()));
        pendingWrites++; retainIo();
        const int status = uv_write(&item->request, stream, &buffer, 1, written);
        if (status != 0) { pendingWrites--; delete item; releaseIo(); return false; }
        return true; // Accepted; true is not a backpressure guarantee.
    }
    void end() {
        if (ending || closing) return;
        ending = true;
        if (regularFd >= 0) { close(); return; }
        if (!stream) return;
        if (!shutdownOnEnd) { if (pendingWrites == 0) close(); return; }
        auto* request = new uv_shutdown_t{}; request->data = new std::shared_ptr<WritableState>(shared_from_this()); retainIo();
        const int status = uv_shutdown(request, stream, [](uv_shutdown_t* request, int) {
            auto* owner = static_cast<std::shared_ptr<WritableState>*>(request->data); auto state = *owner;
            delete owner; delete request; state->close(); releaseIo();
        });
        if (status != 0) { auto* owner = static_cast<std::shared_ptr<WritableState>*>(request->data); delete owner; delete request; close(); releaseIo(); }
    }
    void close() {
        if (regularFd >= 0) {
            closing = true; closeRegularFd();
            auto cb = std::move(closedCallback); closedCallback = nullptr;
            if (cb) cb();
            return;
        }
        if (!handle || closing || uv_is_closing(handle)) return;
        closing = true;
        uv_close(handle, [](uv_handle_t* handle) {
            auto* owner = static_cast<std::shared_ptr<WritableState>*>(handle->data); auto state = *owner;
            const uv_handle_type type = uv_handle_get_type(handle);
            handle->data = nullptr; delete owner;
            if (type == UV_TTY) delete reinterpret_cast<uv_tty_t*>(handle); else delete reinterpret_cast<uv_pipe_t*>(handle);
            state->pipe = nullptr; state->stream = nullptr; state->handle = nullptr;
            auto cb = std::move(state->closedCallback); state->closedCallback = nullptr;
            if (cb) cb();
        });
    }
};

inline uv_pipe_t* makePipe(uv_loop_t* loop, const std::shared_ptr<ReadableState>& state) {
    auto* pipe = new uv_pipe_t{};
    if (uv_pipe_init(loop, pipe, 0) != 0) { delete pipe; return nullptr; }
    pipe->data = new std::shared_ptr<ReadableState>(state); state->pipe = pipe;
    state->stream = reinterpret_cast<uv_stream_t*>(pipe); state->handle = reinterpret_cast<uv_handle_t*>(pipe); return pipe;
}
inline uv_pipe_t* makePipe(uv_loop_t* loop, const std::shared_ptr<WritableState>& state) {
    auto* pipe = new uv_pipe_t{};
    if (uv_pipe_init(loop, pipe, 0) != 0) { delete pipe; return nullptr; }
    pipe->data = new std::shared_ptr<WritableState>(state); state->pipe = pipe;
    state->stream = reinterpret_cast<uv_stream_t*>(pipe); state->handle = reinterpret_cast<uv_handle_t*>(pipe); return pipe;
}
inline uv_tty_t* makeTty(uv_loop_t* loop, int fd, bool readable, const std::shared_ptr<ReadableState>& state) {
    auto* tty = new uv_tty_t{};
    if (uv_tty_init(loop, tty, fd, readable ? 1 : 0) != 0) { delete tty; return nullptr; }
    tty->data = new std::shared_ptr<ReadableState>(state);
    state->stream = reinterpret_cast<uv_stream_t*>(tty); state->handle = reinterpret_cast<uv_handle_t*>(tty); return tty;
}
inline uv_tty_t* makeTty(uv_loop_t* loop, int fd, bool readable, const std::shared_ptr<WritableState>& state) {
    auto* tty = new uv_tty_t{};
    if (uv_tty_init(loop, tty, fd, readable ? 1 : 0) != 0) { delete tty; return nullptr; }
    tty->data = new std::shared_ptr<WritableState>(state);
    state->stream = reinterpret_cast<uv_stream_t*>(tty); state->handle = reinterpret_cast<uv_handle_t*>(tty); return tty;
}
inline std::shared_ptr<ReadableState> openProcessReadable(int fd) {
    auto state = std::make_shared<ReadableState>();
#ifdef _WIN32
    const int duplicate = ::_dup(fd);
#else
    const int duplicate = ::dup(fd);
#endif
    if (duplicate < 0) return state;
    uv_loop_t* currentLoop = loop();
    const uv_handle_type kind = uv_guess_handle(duplicate);
    if (kind == UV_TTY) {
        if (!makeTty(currentLoop, duplicate, true, state)) {
#ifdef _WIN32
            ::_close(duplicate);
#else
            ::close(duplicate);
#endif
        }
        return state;
    }
    if (kind == UV_FILE || kind == UV_UNKNOWN_HANDLE) { state->regularFd = duplicate; return state; }
    auto* pipe = makePipe(currentLoop, state);
    if (!pipe) {
#ifdef _WIN32
        ::_close(duplicate);
#else
        ::close(duplicate);
#endif
        return state;
    }
    if (uv_pipe_open(pipe, duplicate) != 0) {
#ifdef _WIN32
        ::_close(duplicate);
#else
        ::close(duplicate);
#endif
        state->close();
    }
    return state;
}
inline std::shared_ptr<WritableState> openProcessWritable(int fd) {
    auto state = std::make_shared<WritableState>(); state->shutdownOnEnd = false;
#ifdef _WIN32
    const int duplicate = ::_dup(fd);
#else
    const int duplicate = ::dup(fd);
#endif
    if (duplicate < 0) return state;
    uv_loop_t* currentLoop = loop();
    const uv_handle_type kind = uv_guess_handle(duplicate);
    if (kind == UV_TTY) {
        if (!makeTty(currentLoop, duplicate, false, state)) {
#ifdef _WIN32
            ::_close(duplicate);
#else
            ::close(duplicate);
#endif
        } else {
            // Como Node en POSIX: stdout/stderr escriben de forma síncrona, así
            // `process.exit()` no pierde lo ya escrito.
            uv_stream_set_blocking(state->stream, 1);
        }
        return state;
    }
    if (kind == UV_FILE || kind == UV_UNKNOWN_HANDLE) {
        // A duplicated regular fd is owned by WritableState and written with
        // EINTR/partial-write handling; no libuv handle is needed for files.
        state->regularFd = duplicate;
        return state;
    }
    auto* pipe = makePipe(currentLoop, state);
    if (!pipe) {
#ifdef _WIN32
        ::_close(duplicate);
#else
        ::close(duplicate);
#endif
        return state;
    }
    if (uv_pipe_open(pipe, duplicate) != 0) {
#ifdef _WIN32
        ::_close(duplicate);
#else
        ::close(duplicate);
#endif
        state->close();
    } else {
        uv_stream_set_blocking(state->stream, 1);
    }
    return state;
}
} // namespace child_process_detail

namespace child_process_detail {
template <typename Result> struct IsTask : std::false_type {};
template <typename T> struct IsTask<ets::Task<T>> : std::true_type {};
template <typename Callback> std::function<void(std::string)> dataCallback(Callback callback) {
    if constexpr (IsTask<std::decay_t<std::invoke_result_t<Callback&, std::string>>>::value)
        return [callback = std::move(callback)](std::string chunk) mutable { auto task = callback(std::move(chunk)); (void)task; };
    else return std::function<void(std::string)>(std::move(callback));
}
template <typename Callback> std::function<void()> endCallback(Callback callback) {
    if constexpr (IsTask<std::decay_t<std::invoke_result_t<Callback&>>>::value)
        return [callback = std::move(callback)]() mutable { auto task = callback(); (void)task; };
    else return std::function<void()>(std::move(callback));
}
}
class ProcessReadableProperty;
class ProcessWritableProperty;
class ProcessReadable {
public:
    ProcessReadable() = default;
    explicit ProcessReadable(std::shared_ptr<child_process_detail::ReadableState> state) : state_(std::move(state)) {}
    // Un stream del proceso que no se abre hasta el primer uso (estatic:process):
    // abrir stdin/stdout/stderr al arrancar rompe con algunas redirecciones.
    static ProcessReadable deferred(ProcessReadableProperty& owner) { ProcessReadable stream; stream.owner_ = &owner; return stream; }
    // Callbacks síncronos o async (#199): un callback que devuelve una tarea se
    // lanza desacoplado en el event loop por cada evento, como en Node (los
    // chunks pueden solaparse). Se elige por la firma, no por sobrecarga:
    // std::function<void(...)> también aceptaría un callable que devuelve Task.
    template <typename Callback>
    ProcessReadable& on(const std::string& event, Callback callback) {
        resolve();
        if constexpr (std::is_invocable_v<Callback&, std::string>) {
            if (event == "data" && state_ && !state_->ended) { state_->dataCallbacks.push_back(child_process_detail::dataCallback(std::move(callback))); state_->start(); }
        } else {
            if (event == "end" && state_) {
                if (state_->ended) { auto cb = child_process_detail::endCallback(std::move(callback)); if (cb) cb(); }
                else { state_->endCallbacks.push_back(child_process_detail::endCallback(std::move(callback))); state_->start(); }
            }
        }
        return *this;
    }
private:
    void resolve();
    std::shared_ptr<child_process_detail::ReadableState> state_;
    ProcessReadableProperty* owner_ = nullptr;
    friend class ChildProcess;
    friend class ProcessReadableProperty;
};

class ProcessWritable {
public:
    ProcessWritable() = default;
    explicit ProcessWritable(std::shared_ptr<child_process_detail::WritableState> state) : state_(std::move(state)) {}
    static ProcessWritable deferred(ProcessWritableProperty& owner) { ProcessWritable stream; stream.owner_ = &owner; return stream; }
    bool write(const std::string& contents) { resolve(); return state_ && state_->write(contents); }
    void end() { resolve(); if (state_) state_->end(); }
private:
    void resolve();
    std::shared_ptr<child_process_detail::WritableState> state_;
    ProcessWritableProperty* owner_ = nullptr;
    friend class ChildProcess;
    friend class ProcessWritableProperty;
};

class ProcessReadableProperty {
public:
    explicit ProcessReadableProperty(int fd = 0) : fd_(fd) {}
    template <typename Callback>
    ProcessReadableProperty& on(const std::string& event, Callback callback) { auto stream = ensure(); stream.on(event, std::move(callback)); return *this; }
    ProcessReadable stream() { return ensure(); }
    void close() { if (state_) state_->close(); }
private:
    ProcessReadable ensure() { if (!state_) state_ = child_process_detail::openProcessReadable(fd_); return ProcessReadable(state_); }
    int fd_;
    std::shared_ptr<child_process_detail::ReadableState> state_;
    friend class ProcessReadable;
};
class ProcessWritableProperty {
public:
    explicit ProcessWritableProperty(int fd = 1) : fd_(fd) {}
    bool write(const std::string& contents) { return ensure().write(contents); }
    void end() { ensure().end(); }
    ProcessWritable stream() { return ensure(); }
    void close() { if (state_) state_->close(); }
private:
    ProcessWritable ensure() { if (!state_) state_ = child_process_detail::openProcessWritable(fd_); return ProcessWritable(state_); }
    int fd_;
    std::shared_ptr<child_process_detail::WritableState> state_;
    friend class ProcessWritable;
};
inline void ProcessReadable::resolve() { if (!state_ && owner_) state_ = owner_->ensure().state_; }
inline void ProcessWritable::resolve() { if (!state_ && owner_) state_ = owner_->ensure().state_; }

struct ChildProcessState {
    uv_process_t* process = nullptr;
    std::shared_ptr<child_process_detail::WritableState> input;
    std::shared_ptr<child_process_detail::ReadableState> output, errorOutput;
    std::vector<std::function<void(double)>> exitCallbacks, closeCallbacks;
    std::vector<std::function<void(std::string)>> errorCallbacks;
    std::string spawnError;
    double exitCode = -1;
    int signal = 0, streamsClosed = 0;
    bool exited = false, closed = false, ioRetained = false;
    // El estado se mantiene vivo hasta emitir "close", aunque el programa no guarde el
    // ChildProcess: las tuberías pueden cerrarse después que el proceso (#519).
    std::shared_ptr<ChildProcessState> self;
    void retain(const std::shared_ptr<ChildProcessState>& state) { self = state; ioRetained = true; child_process_detail::retainIo(); }
    void emitError(const std::string& message) { const auto callbacks = errorCallbacks; for (const auto& cb : callbacks) if (cb) cb(message); }
    void emitExit() { const auto callbacks = exitCallbacks; for (const auto& cb : callbacks) if (cb) cb(exitCode); }
    void emitClose() { const auto callbacks = closeCallbacks; for (const auto& cb : callbacks) if (cb) cb(exitCode); }
    void maybeClose() {
        if (!exited || streamsClosed < 3 || closed) return;
        const auto held = std::move(self); // hasta el final de esta función
        closed = true; emitClose();
        exitCallbacks.clear(); closeCallbacks.clear(); errorCallbacks.clear();
        if (ioRetained) { ioRetained = false; child_process_detail::releaseIo(); }
    }
    void streamClosed() { streamsClosed++; maybeClose(); }
    void onExit(std::int64_t status, int termSignal) {
        exited = true; exitCode = termSignal == 0 ? static_cast<double>(status) : -1.0; signal = termSignal;
        emitExit(); if (input) input->end(); maybeClose();
    }
};

class ChildProcess {
public:
    ChildProcess() = default;
    explicit ChildProcess(std::shared_ptr<ChildProcessState> state) : state_(std::move(state)) {}
    ProcessWritable stdinStream() const { return ProcessWritable(state_ ? state_->input : nullptr); }
    ProcessReadable stdoutStream() const { return ProcessReadable(state_ ? state_->output : nullptr); }
    ProcessReadable stderrStream() const { return ProcessReadable(state_ ? state_->errorOutput : nullptr); }
    ChildProcess& on(const std::string& event, std::function<void(double)> callback) {
        if (!state_) return *this;
        if (event == "exit") { if (state_->exited) { if (callback) callback(state_->exitCode); } else state_->exitCallbacks.push_back(std::move(callback)); }
        else if (event == "close") { if (state_->closed) { if (callback) callback(state_->exitCode); } else state_->closeCallbacks.push_back(std::move(callback)); }
        return *this;
    }
    ChildProcess& on(const std::string& event, std::function<void(std::string)> callback) {
        if (state_ && event == "error") { if (!state_->spawnError.empty()) { if (callback) callback(state_->spawnError); } else if (!state_->closed) state_->errorCallbacks.push_back(std::move(callback)); }
        return *this;
    }
private:
    std::shared_ptr<ChildProcessState> state_;
};

class ChildProcessModule {
public:
    ChildProcess spawn(const std::string& program, const std::vector<std::string>& arguments) const {
        auto state = std::make_shared<ChildProcessState>();
        state->input = std::make_shared<child_process_detail::WritableState>();
        state->output = std::make_shared<child_process_detail::ReadableState>();
        state->errorOutput = std::make_shared<child_process_detail::ReadableState>();
        std::weak_ptr<ChildProcessState> weak = state;
        state->input->closedCallback = [weak]() { if (auto owner = weak.lock()) owner->streamClosed(); };
        state->output->closedCallback = [weak]() { if (auto owner = weak.lock()) owner->streamClosed(); };
        state->errorOutput->closedCallback = [weak]() { if (auto owner = weak.lock()) owner->streamClosed(); };
        uv_loop_t* loop = child_process_detail::loop();
        uv_pipe_t* input = child_process_detail::makePipe(loop, state->input);
        uv_pipe_t* output = child_process_detail::makePipe(loop, state->output);
        uv_pipe_t* errorOutput = child_process_detail::makePipe(loop, state->errorOutput);
        if (!input || !output || !errorOutput) {
            state->spawnError = "No se pudieron inicializar las tuberias del subproceso"; state->exited = true;
            state->retain(state);
            if (!input) state->streamsClosed++; if (!output) state->streamsClosed++; if (!errorOutput) state->streamsClosed++;
            if (input) state->input->close(); if (output) state->output->close(); if (errorOutput) state->errorOutput->close();
            state->maybeClose(); return ChildProcess(std::move(state));
        }
        std::vector<char*> argv; argv.reserve(arguments.size() + 2); argv.push_back(const_cast<char*>(program.c_str()));
        for (const auto& argument : arguments) argv.push_back(const_cast<char*>(argument.c_str())); argv.push_back(nullptr);
        uv_stdio_container_t stdio[3]{};
        stdio[0].flags = static_cast<uv_stdio_flags>(UV_CREATE_PIPE | UV_READABLE_PIPE); stdio[0].data.stream = reinterpret_cast<uv_stream_t*>(input);
        stdio[1].flags = static_cast<uv_stdio_flags>(UV_CREATE_PIPE | UV_WRITABLE_PIPE); stdio[1].data.stream = reinterpret_cast<uv_stream_t*>(output);
        stdio[2].flags = static_cast<uv_stdio_flags>(UV_CREATE_PIPE | UV_WRITABLE_PIPE); stdio[2].data.stream = reinterpret_cast<uv_stream_t*>(errorOutput);
        uv_process_options_t options{};
        options.exit_cb = [](uv_process_t* process, std::int64_t status, int signal) {
            auto* owner = static_cast<std::shared_ptr<ChildProcessState>*>(process->data); auto state = *owner; state->onExit(status, signal);
            uv_close(reinterpret_cast<uv_handle_t*>(process), [](uv_handle_t* handle) { auto* held = static_cast<std::shared_ptr<ChildProcessState>*>(handle->data); handle->data = nullptr; delete held; delete reinterpret_cast<uv_process_t*>(handle); });
        };
        options.file = program.c_str(); options.args = argv.data(); options.stdio_count = 3; options.stdio = stdio;
        auto* process = new uv_process_t{}; process->data = new std::shared_ptr<ChildProcessState>(state); state->process = process;
        const int status = uv_spawn(loop, process, &options);
        if (status != 0) {
            state->spawnError = uv_strerror(status); state->exited = true;
            state->retain(state);
            state->input->close(); state->output->close(); state->errorOutput->close();
            uv_close(reinterpret_cast<uv_handle_t*>(process), [](uv_handle_t* handle) {
                auto* held = static_cast<std::shared_ptr<ChildProcessState>*>(handle->data);
                handle->data = nullptr; delete held; delete reinterpret_cast<uv_process_t*>(handle);
            });
            return ChildProcess(std::move(state));
        }
        state->retain(state);
        // Start draining immediately. Callers register listeners before they
        // pump the loop; this also prevents unread stderr/stdout pipes blocking
        // children that produce output the caller intentionally ignores.
        state->output->start(); state->errorOutput->start();
        return ChildProcess(std::move(state));
    }
};

struct ProcessStdio {
    ProcessStdio() : stdin(0), stdout(1), stderr(2) {}
    void finish() { stdin.close(); stdout.close(); stderr.close(); }
    ProcessReadableProperty stdin;
    ProcessWritableProperty stdout;
    ProcessWritableProperty stderr;
};

inline ChildProcessModule child_process{};
inline ProcessStdio processStdio{};

namespace child_process_detail {
// `process.exit()` termina en el acto, como en Node: vacía los buffers de C y
// C++ y sale con _Exit. Así no se ejecutan los destructores estáticos, que
// volverían a correr el bucle de libuv y esperarían a que `process.stdin` (o el
// pipe de un hijo) recibiera más datos. stdout/stderr ya escriben de forma
// síncrona (uv_stream_set_blocking), así que su salida no se pierde.
[[noreturn]] inline void exitNow(int code) noexcept {
    std::cout.flush(); std::cerr.flush(); std::fflush(nullptr);
    std::_Exit(code);
}
inline const bool exitHookInstalled = (ets_exit_now = &exitNow, true);
} // namespace child_process_detail

// Pump the shared libuv loop while process IO sources remain. UV_RUN_DEFAULT
// cannot be used because the event-loop wake handle stays active for program life.
inline void runProcessIo() {
    uv_loop_t* loop = child_process_detail::loop();
    for (;;) {
        while (child_process_detail::activeIoCount().load(std::memory_order_relaxed) > 0) {
            if (uv_run(loop, UV_RUN_ONCE) == 0) break;
            // External child/stdio handles are not registered in the event
            // loop's poll table; after blocking for their event, let the
            // managed loop resume coroutines queued by onWake/callbacks.
            if (child_process_detail::activeIoCount().load(std::memory_order_relaxed) > 0) defaultEventLoop.runOne();
        }
        // A Node event listener may schedule detached dialect tasks. Drain
        // those while stdio wrappers are still open; tasks can add more IO.
        defaultEventLoop.drainDetached();
        if (child_process_detail::activeIoCount().load(std::memory_order_relaxed) == 0) break;
    }
    processStdio.finish();
    uv_run(loop, UV_RUN_NOWAIT);
}

} // namespace ets
