// Implementación de runtime/ets_http_curl_client.hpp (#377). Con ETS_RUNTIME_PRECOMPILED se compila
// aparte; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/ets_http_curl_client.hpp"
#include "runtime/ets_http_curl_detail.hpp"
#include <curl/curl.h>
#include <cstring>
#include <memory>
#include <mutex>
#include <optional>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>
namespace ets::detail {

ETS_API size_t curlHeaderCb(char* p, size_t s, size_t n, void* ud) {
    auto* out = static_cast<HttpClientResponse*>(ud);
    const std::size_t total = s * n;
    std::string line(p, total);
    // Quita \r\n al final si los tiene.
    while (!line.empty() && (line.back() == '\n' || line.back() == '\r')) {
        line.pop_back();
    }
    // Nueva respuesta (p. ej. tras una redirección): descartar cabeceras anteriores.
    if (line.empty()) return total;
    if (line.compare(0, 5, "HTTP/") == 0) { out->headers_.clear(); return total; }
    const auto colon = line.find(':');
    if (colon == std::string::npos) return total;
    std::string name = line.substr(0, colon);
    std::string value = line.substr(colon + 1);
    // Trim leading whitespace del value.
    std::size_t vs = 0;
    while (vs < value.size() && (value[vs] == ' ' || value[vs] == '\t')) ++vs;
    value = value.substr(vs);
    out->headers_.emplace_back(std::move(name), std::move(value));
    return total;
}

class CurlHandlePool {
public:
    CURL* acquire() {
        std::lock_guard lock(mutex_);
        if (!idle_.empty()) {
            CURL* h = idle_.back();
            idle_.pop_back();
            return h;
        }
        return curl_easy_init();
    }
    void release(CURL* h) {
        if (!h) return;
        curl_easy_reset(h);
        std::lock_guard lock(mutex_);
        if (idle_.size() < 16) {
            idle_.push_back(h);
            return;
        }
        curl_easy_cleanup(h);
    }
    ~CurlHandlePool() {
        std::lock_guard lock(mutex_);
        for (CURL* h : idle_) curl_easy_cleanup(h);
        idle_.clear();
    }
private:
    std::mutex mutex_;
    std::vector<CURL*> idle_;
};

inline CurlHandlePool& curlHandlePool() {
    static CurlHandlePool pool;
    return pool;
}

struct PooledCurlHandle {
    CURL* handle = nullptr;
    PooledCurlHandle() : handle(curlHandlePool().acquire()) {}
    PooledCurlHandle(const PooledCurlHandle&) = delete;
    PooledCurlHandle& operator=(const PooledCurlHandle&) = delete;
    ~PooledCurlHandle() { if (handle) curlHandlePool().release(handle); }
    explicit operator bool() const noexcept { return handle != nullptr; }
};

inline void configureEasyHandle(CURL* h, const std::string& url, long timeoutSec = 30) {
    curl_easy_setopt(h, CURLOPT_URL, url.c_str());
#ifdef CURLOPT_PROTOCOLS_STR
    curl_easy_setopt(h, CURLOPT_PROTOCOLS_STR, "http,https");
    curl_easy_setopt(h, CURLOPT_REDIR_PROTOCOLS_STR, "http,https");
#else
    curl_easy_setopt(h, CURLOPT_PROTOCOLS, static_cast<long>(CURLPROTO_HTTP | CURLPROTO_HTTPS));
    curl_easy_setopt(h, CURLOPT_REDIR_PROTOCOLS, static_cast<long>(CURLPROTO_HTTP | CURLPROTO_HTTPS));
#endif
    curl_easy_setopt(h, CURLOPT_TIMEOUT, timeoutSec);
    curl_easy_setopt(h, CURLOPT_CONNECTTIMEOUT, timeoutSec);
    curl_easy_setopt(h, CURLOPT_NOSIGNAL, 1L);  // thread-safe
    curl_easy_setopt(h, CURLOPT_FOLLOWLOCATION, 1L);  // redirects
    curl_easy_setopt(h, CURLOPT_MAXREDIRS, 5L);
    curl_easy_setopt(h, CURLOPT_ACCEPT_ENCODING, "");  // gzip/deflate
    curl_easy_setopt(h, CURLOPT_TCP_KEEPALIVE, 1L);
}

ETS_API CURL* makeEasyHandle(const std::string& url, long timeoutSec) {
    CURL* h = curl_easy_init();
    if (!h) return nullptr;
    configureEasyHandle(h, url, timeoutSec);
    return h;
}
} // namespace ets::detail
namespace ets {

ETS_API ets::Result<ets::HttpClientResponse> httpClientGet(const std::string& url) {
    detail::ensureCurlGlobalInit();
    detail::PooledCurlHandle pooled;
    if (!pooled) return ets::Result<ets::HttpClientResponse>::failure("curl_easy_init failed");
    CURL* h = pooled.handle;
    detail::configureEasyHandle(h, url);
    detail::WriteBuf wb;
    HttpClientResponse resp;
    curl_easy_setopt(h, CURLOPT_HTTPGET, 1L);
    curl_easy_setopt(h, CURLOPT_WRITEFUNCTION, detail::curlWriteCb);
    curl_easy_setopt(h, CURLOPT_WRITEDATA, &wb);
    curl_easy_setopt(h, CURLOPT_HEADERFUNCTION, detail::curlHeaderCb);
    curl_easy_setopt(h, CURLOPT_HEADERDATA, &resp);
    CURLcode rc = curl_easy_perform(h);
    if (rc != CURLE_OK) {
        std::string err = "GET " + url + " failed: ";
        err += curl_easy_strerror(rc);
        return ets::Result<ets::HttpClientResponse>::failure(std::move(err));
    }
    long status = 0;
    curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status);
    resp.status_ = static_cast<int>(status);
    resp.body_ = std::move(wb.data);
    return ets::Result<ets::HttpClientResponse>::success(std::move(resp));
}

ETS_API ets::Result<ets::HttpClientResponse> httpClientPost(const std::string& url,
                                                const std::string& body,
                                                const std::string& contentType) {
    for (unsigned char c : contentType) {
        if (c == '\r' || c == '\n' || c == '\0') {
            return ets::Result<ets::HttpClientResponse>::failure("TypeError: Invalid Content-Type header");
        }
    }
    detail::ensureCurlGlobalInit();
    detail::PooledCurlHandle pooled;
    if (!pooled) return ets::Result<ets::HttpClientResponse>::failure("curl_easy_init failed");
    CURL* h = pooled.handle;
    detail::configureEasyHandle(h, url);
    detail::WriteBuf wb;
    HttpClientResponse resp;
    curl_easy_setopt(h, CURLOPT_POST, 1L);
    curl_easy_setopt(h, CURLOPT_POSTFIELDS, body.c_str());
    curl_easy_setopt(h, CURLOPT_POSTFIELDSIZE, static_cast<long>(body.size()));
    struct curl_slist* headers = nullptr;
    if (!contentType.empty()) {
        const std::string hdr = "Content-Type: " + contentType;
        headers = curl_slist_append(headers, hdr.c_str());
    }
    if (headers) curl_easy_setopt(h, CURLOPT_HTTPHEADER, headers);
    curl_easy_setopt(h, CURLOPT_WRITEFUNCTION, detail::curlWriteCb);
    curl_easy_setopt(h, CURLOPT_WRITEDATA, &wb);
    curl_easy_setopt(h, CURLOPT_HEADERFUNCTION, detail::curlHeaderCb);
    curl_easy_setopt(h, CURLOPT_HEADERDATA, &resp);
    CURLcode rc = curl_easy_perform(h);
    if (headers) curl_slist_free_all(headers);
    if (rc != CURLE_OK) {
        std::string err = "POST " + url + " failed: ";
        err += curl_easy_strerror(rc);
        return ets::Result<ets::HttpClientResponse>::failure(std::move(err));
    }
    long status = 0;
    curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status);
    resp.status_ = static_cast<int>(status);
    resp.body_ = std::move(wb.data);
    return ets::Result<ets::HttpClientResponse>::success(std::move(resp));
}
} // namespace ets
