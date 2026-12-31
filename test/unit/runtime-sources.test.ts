// Invariantes de las fuentes C++ del runtime.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("libuv lifetime: handles usan almacenamiento estable", () => {
  const header = readFileSync("runtime/ets_event_loop_libuv_api.hpp", "utf8");
  assert.match(header, /std::list<std::unique_ptr<TimerEntry>>\s+timers_/);
  assert.match(header, /std::unordered_map<int,\s*std::unique_ptr<PollState>>\s+polls_/);
  assert.match(header, /std::list<PollEntry>\s+entries/);
  assert.doesNotMatch(header, /std::deque<TimerEntry>/);
  assert.doesNotMatch(header, /std::vector<PollEntry>/);
});

test("libuv lifetime: timer y poll se liberan desde uv_close callback", () => {
  const source = readFileSync("runtime/runtime_ets_libuv.cpp", "utf8");
  assert.match(source, /uv_close\([^;]+onTimerClosed\)/s);
  assert.match(source, /uv_close\([^;]+onPollClosed\)/s);
  assert.match(source, /onTimerClosed[\s\S]+eraseClosedTimer/);
  assert.match(source, /onPollClosed[\s\S]+eraseClosedPoll/);
  assert.doesNotMatch(source, /timers_\.clear\(\)/);
  assert.doesNotMatch(source, /polls_\.clear\(\)/);
});

test("race lifetime: transfiere al event loop los frames perdedores", () => {
  const source = readFileSync("runtime/ets_async.hpp", "utf8");
  assert.match(source, /auto handle = tasks\[loser\]\.release\(\)/);
  assert.match(source, /defaultEventLoop\.detach\(handle\)/);
  assert.doesNotMatch(source, /T race\(const std::vector<Task<T>>& tasks\)/);
});

test("timeout: construye candidatos validos y devuelve el resultado de race", () => {
  const source = readFileSync("runtime/ets_async.hpp", "utf8");
  assert.match(source, /std::vector<Task<T>> candidates/);
  assert.match(source, /candidates\.push_back\(std::move\(task\)\)/);
  assert.match(source, /co_return race<T>\(candidates\)/);
  assert.doesNotMatch(source, /Task<T> winner = race<T>/);
});

test("Drogon: http_query usa lookup sin cache persistente", () => {
  const source = readFileSync("runtime/ets_http_drogon.hpp", "utf8");
  assert.match(source, /return detail::rawQueryValue\(req\.rawQuery, name\)/);
  assert.doesNotMatch(source, /thread_local/);
});

test("HTTP query: lookup nativo conserva semantica con 100000 queries", () => {
  const directory = mkdtempSync(join(tmpdir(), "ets-http-query-"));
  try {
    const binary = join(directory, "test_http_query");
    execFileSync(process.env.CXX || "g++", [
      "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-fno-exceptions",
      "-I.", "runtime/tests/test_http_query.cpp", "-pthread", "-o", binary,
    ], { timeout: 30000 });
    const output = execFileSync(binary, { encoding: "utf8", timeout: 30000 });
    assert.match(output, /http-query: OK \(100000 queries, 4 threads\)/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("HTTP limits: defaults aplican cola, payload y timeouts antes de listen", () => {
  const source = readFileSync("runtime/ets_http_httplib.hpp", "utf8");
  assert.match(source, /limits\.workers, limits\.workers, limits\.queuedConnections/);
  assert.match(source, /set_payload_max_length\(limits\.bodyBytes\)/);
  assert.match(source, /set_read_timeout\(limits\.readTimeoutSeconds\)/);
  assert.match(source, /set_write_timeout\(limits\.writeTimeoutSeconds\)/);
  assert.match(source, /set_keep_alive_timeout\(limits\.keepAliveTimeoutSeconds\)/);
  assert.match(source, /set_keep_alive_max_count\(limits\.keepAliveRequests\)/);
  assert.match(source, /if \(!limits\.valid\(\)\) std::abort\(\)/);
});

test("HTTP routing: los nombres de parametros son locales a cada ruta", () => {
  const source = readFileSync("runtime/ets_http_httplib.hpp", "utf8");
  assert.match(source, /std::vector<std::string> names;\s*std::string regex = pathToRegex\(path, &names\)/);
  assert.doesNotMatch(source, /paramNames_/);
});

test("HTTP headers: lookup normaliza el nombre igual que el adaptador", () => {
  const source = readFileSync("runtime/ets_http_httplib.hpp", "utf8");
  const helper = source.slice(source.indexOf("inline std::string http_header"));
  assert.match(helper, /tolower\(static_cast<unsigned char>\(c\)\)/);
  assert.match(helper, /req\.headers\.find\(lower\)/);
});

test("TLS async: SSL* usa RAII unique_ptr en acceptTls y connectTls", () => {
  const source = readFileSync("runtime/ets_tls_async.cpp", "utf8");
  assert.match(source, /std::unique_ptr<SSL,\s*decltype\(&::SSL_free\)>\s+ssl/);
  assert.doesNotMatch(source, /SSL\*\s+ssl\s*=/);
});

test("node:crypto: timingSafeEqual compara todos los bytes en tiempo constante", () => {
  const source = readFileSync("runtime/lib/node/crypto.hpp", "utf8");
  const helper = source.slice(source.indexOf("timingSafeEqual"));
  assert.match(helper, /volatile unsigned char diff/);
  assert.match(helper, /\^/);
});

test("runtime leaks: ChildProcess, readline, node:http y ~LibuvEventLoop rompen ciclos y drenan handles", () => {
  const cp = readFileSync("runtime/ets_child_process.hpp", "utf8");
  assert.match(cp, /exitCallbacks\.clear\(\);\s*closeCallbacks\.clear\(\);\s*errorCallbacks\.clear\(\)/);
  assert.match(cp, /dataCallbacks\.clear\(\);\s*endCallbacks\.clear\(\)/);
  const rl = readFileSync("runtime/lib/node/readline.ts", "utf8");
  assert.match(rl, /state\.lines\s*=\s*\[\];\s*state\.ends\s*=\s*\[\]/);
  const http = readFileSync("runtime/lib/node/http.ts", "utf8");
  // Ni las conexiones ni lo que tarda una respuesta tienen un tope fijo; el límite de cuerpo es configurable (maxBodyBytes, desactivable con 0).
  assert.doesNotMatch(http, /maxConnections|refuse\(connection, 503\)|checks\s*>=/);
  assert.match(http, /maxBodyBytes/);
  assert.match(http, /state\.handlers\s*=\s*\[\];\s*state\.asyncHandlers\s*=\s*\[\]/);
  const uv = readFileSync("runtime/runtime_ets_libuv.cpp", "utf8");
  const dtor = uv.slice(uv.indexOf("LibuvEventLoop::~LibuvEventLoop()"), uv.indexOf("LibuvEventLoop::TimerEntry*"));
  assert.ok(dtor.indexOf("detached_") < dtor.indexOf("uv_run(&loop_, UV_RUN_DEFAULT)"));
});

test("WeakMap/WeakSet: tabla hash O(1), soporte ets::ir::Weak y purga incremental en lecturas", () => {
  const weak = readFileSync("runtime/ets_weak.hpp", "utf8");
  assert.match(weak, /std::unordered_map<const void\*,\s*Entry>/);
  assert.match(weak, /ets::ir::Weak<K>/);
  const getFn = weak.slice(weak.indexOf("R get("), weak.indexOf("R has("));
  assert.match(getFn, /map\.sweepStep\(\)/);
});

test("Hito 4 perf: Slot::set reutiliza capacidad, OrderedTable::firstLive_, EVP streaming, EventEmitter O(1) y Rc::make_shared", () => {
  const ir = readFileSync("runtime/ets_ir.hpp", "utf8");
  assert.match(ir, /if \(value\) \{ \*value = std::forward<U>\(next\); return; \}/);
  assert.match(ir, /__builtin_constant_p\(x\)/);
  const map = readFileSync("runtime/ets_map.hpp", "utf8");
  assert.match(map, /std::size_t firstLive_ = 0;/);
  const rc = readFileSync("runtime/ets_rc.hpp", "utf8");
  assert.match(rc, /std::make_shared<T>\(std::move\(value\)\)/);
  const fs = readFileSync("runtime/lib/node/fs.hpp", "utf8");
  assert.match(fs, /text\.reserve\(/);
  const crypto = readFileSync("runtime/lib/node/crypto.hpp", "utf8");
  assert.match(crypto, /EVP_MD_CTX/);
  const evHpp = readFileSync("runtime/lib/node/events.hpp", "utf8");
  assert.match(evHpp, /struct EventArg/);
  assert.match(evHpp, /event_tag<P>\(\)/);
  const evTs = readFileSync("runtime/lib/node/events.ts", "utf8");
  assert.match(evTs, /byEvent:\s*Map<string,\s*rc<__EventBucket>>/);
  assert.match(evTs, /export class __RunList/);
});

test("Hito 5 perf: Head de 16 B, CellBox no atómico por defecto y libuv O(1) con filtro onPoll", () => {
  const ref = readFileSync("runtime/ets_ref.hpp", "utf8");
  assert.match(ref, /struct TypeOps/);
  assert.match(ref, /static_assert\(sizeof\(Head\) == 16/);
  const ir = readFileSync("runtime/ets_ir.hpp", "utf8");
  assert.match(ir, /template<class T> struct CellBox/);
  assert.doesNotMatch(ir, /std::shared_ptr<Slot<T>>/);
  const uv = readFileSync("runtime/runtime_ets_libuv.cpp", "utf8");
  const eraseTimer = uv.slice(uv.indexOf("eraseClosedTimer("), uv.indexOf("eraseClosedPoll("));
  assert.doesNotMatch(eraseTimer, /std::find_if/);
  const erasePoll = uv.slice(uv.indexOf("eraseClosedPoll("), uv.indexOf("waitFor("));
  assert.doesNotMatch(erasePoll, /std::find_if/);
  const closeUser = uv.slice(uv.indexOf("closeUserTimer("), uv.indexOf("onUserTimerClosed("));
  assert.doesNotMatch(closeUser, /std::find_if/);
  const onPoll = uv.slice(uv.indexOf("LibuvEventLoop::onPoll("), uv.indexOf("LibuvEventLoop::onTimerForPoll("));
  assert.match(onPoll, /UV_READABLE/);
  assert.match(onPoll, /UV_WRITABLE/);
});

test("Hito 6: Fn::self/self_fn sin ciclo, workers cooperativos y waiters seguros, CurlHandlePool y Promise.any AggregateError", () => {
  const ref = readFileSync("runtime/ets_ref.hpp", "utf8");
  assert.match(ref, /struct SelfMade : Body/);
  assert.match(ref, /static Fn self\(/);
  const ir = readFileSync("runtime/ets_ir.hpp", "utf8");
  assert.match(ir, /FnType self_fn\(/);
  const worker = readFileSync("runtime/ets_worker.hpp", "utf8");
  assert.match(worker, /throw WorkerExitSignal/);
  assert.match(worker, /state\.onFinish = nullptr;/);
  assert.match(worker, /~Exited\(\)/);
  assert.doesNotMatch(worker, /std::pair<std::coroutine_handle<>,\s*double\*>/);
  const curl = readFileSync("runtime/ets_http_curl_client.cpp", "utf8");
  assert.match(curl, /class CurlHandlePool/);
  assert.match(curl, /curl_easy_reset\(/);
  const asyncHpp = readFileSync("runtime/ets_async.hpp", "utf8");
  assert.match(asyncHpp, /MakeAggregate makeAggregate/);
  assert.match(asyncHpp, /inline void loopTurn\(\) noexcept\(ETS_LOOP_NOEXCEPT\)/);
});
