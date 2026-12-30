// Implementación de runtime/lib/fetch.hpp (#377). Con ETS_RUNTIME_PRECOMPILED se
// compila aparte; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/lib/fetch.hpp"
#include "runtime/ets_http_curl_detail.hpp"
#include <string>
#include <utility>
#include <vector>

namespace ets_fetch_lib {

namespace {

int cancelProgressCb(void* clientp, curl_off_t, curl_off_t, curl_off_t, curl_off_t) {
    const auto* token = static_cast<const ets::CancellationToken*>(clientp);
    return (token && token->isCancelled()) ? 1 : 0;
}

bool hasForbiddenHeaderChar(const std::string& text) {
    for (unsigned char c : text) {
        if (c == '\r' || c == '\n' || c == '\0') return true;
    }
    return false;
}

bool validHeaderName(const std::string& name) {
    if (name.empty()) return false;
    for (unsigned char c : name) {
        if (c <= 0x20 || c >= 0x7f || c == ':') return false;
    }
    return true;
}

ets::Result<ets::HttpClientResponse> performRequest(
        const std::string& method, const std::string& url,
        const std::vector<std::string>& names, const std::vector<std::string>& values,
        const std::string& body, const ets::CancellationToken* token) {
    if (token && token->isCancelled()) {
        return ets::Result<ets::HttpClientResponse>::failure("AbortError: The operation was aborted");
    }
    if (method.empty() || hasForbiddenHeaderChar(method) || method.find(' ') != std::string::npos) {
        return ets::Result<ets::HttpClientResponse>::failure("TypeError: Invalid HTTP method");
    }
    for (std::size_t at = 0; at < names.size() && at < values.size(); ++at) {
        if (!validHeaderName(names[at])) {
            return ets::Result<ets::HttpClientResponse>::failure("TypeError: Invalid HTTP header name");
        }
        if (hasForbiddenHeaderChar(values[at])) {
            return ets::Result<ets::HttpClientResponse>::failure("TypeError: Invalid HTTP header value");
        }
    }
    ets::detail::ensureCurlGlobalInit();
    CURL* h = ets::detail::makeEasyHandle(url, 30);
    if (!h) return ets::Result<ets::HttpClientResponse>::failure("curl_easy_init failed");

    ets::detail::WriteBuf buffer;
    ets::HttpClientResponse response;

    if (method == "GET") curl_easy_setopt(h, CURLOPT_HTTPGET, 1L);
    else if (method == "HEAD") curl_easy_setopt(h, CURLOPT_NOBODY, 1L);
    else if (method == "POST") curl_easy_setopt(h, CURLOPT_POST, 1L);
    else curl_easy_setopt(h, CURLOPT_CUSTOMREQUEST, method.c_str());

    if (!body.empty() || (method != "GET" && method != "HEAD")) {
        curl_easy_setopt(h, CURLOPT_POSTFIELDS, body.c_str());
        curl_easy_setopt(h, CURLOPT_POSTFIELDSIZE, static_cast<long>(body.size()));
    }

    struct curl_slist* headers = nullptr;
    for (std::size_t at = 0; at < names.size() && at < values.size(); ++at) {
        std::string line;
        line.reserve(names[at].size() + values[at].size() + 2);
        line.append(names[at]);
        line.append(": ");
        line.append(values[at]);
        headers = curl_slist_append(headers, line.c_str());
    }
    if (headers) curl_easy_setopt(h, CURLOPT_HTTPHEADER, headers);

    curl_easy_setopt(h, CURLOPT_WRITEFUNCTION, ets::detail::curlWriteCb);
    curl_easy_setopt(h, CURLOPT_WRITEDATA, &buffer);
    curl_easy_setopt(h, CURLOPT_HEADERFUNCTION, ets::detail::curlHeaderCb);
    curl_easy_setopt(h, CURLOPT_HEADERDATA, &response);

    if (token) {
        curl_easy_setopt(h, CURLOPT_NOPROGRESS, 0L);
        curl_easy_setopt(h, CURLOPT_XFERINFOFUNCTION, cancelProgressCb);
        curl_easy_setopt(h, CURLOPT_XFERINFODATA, const_cast<ets::CancellationToken*>(token));
    }

    const CURLcode code = curl_easy_perform(h);
    if (headers) curl_slist_free_all(headers);

    if (code != CURLE_OK) {
        std::string error = (token && token->isCancelled())
            ? std::string("AbortError: The operation was aborted")
            : ("fetch " + method + " " + url + " failed: " + curl_easy_strerror(code));
        curl_easy_cleanup(h);
        return ets::Result<ets::HttpClientResponse>::failure(std::move(error));
    }

    long status = 0;
    curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status);
    response.status_ = static_cast<int>(status);
    response.body_ = std::move(buffer.data);
    curl_easy_cleanup(h);
    return ets::Result<ets::HttpClientResponse>::success(std::move(response));
}

}  // namespace

ETS_API ets::Result<ets::HttpClientResponse> requestSync(const std::string& method, const std::string& url,
        const std::vector<std::string>& names, const std::vector<std::string>& values, const std::string& body) {
    return performRequest(method, url, names, values, body, nullptr);
}

ETS_API ets::Result<ets::HttpClientResponse> requestSyncWithToken(const std::string& method, const std::string& url,
        const std::vector<std::string>& names, const std::vector<std::string>& values, const std::string& body,
        ets::CancellationToken token) {
    return performRequest(method, url, names, values, body, &token);
}

ETS_API ets::Task<ets::Result<ets::HttpClientResponse>> request(std::string method, std::string url,
        std::vector<std::string> names, std::vector<std::string> values, std::string body) {
    ets::detail::ensureCurlGlobalInit();
    co_return co_await ets::runBlocking([method = std::move(method), url = std::move(url),
                                         names = std::move(names), values = std::move(values),
                                         body = std::move(body)]() {
        return requestSync(method, url, names, values, body);
    });
}

ETS_API ets::Task<ets::Result<ets::HttpClientResponse>> requestWithToken(std::string method, std::string url,
        std::vector<std::string> names, std::vector<std::string> values, std::string body,
        ets::CancellationToken token) {
    ets::detail::ensureCurlGlobalInit();
    co_return co_await ets::runBlocking([method = std::move(method), url = std::move(url),
                                         names = std::move(names), values = std::move(values),
                                         body = std::move(body), token]() {
        return requestSyncWithToken(method, url, names, values, body, token);
    });
}

}  // namespace ets_fetch_lib
