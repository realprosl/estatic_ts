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

bool isSpecialOriginChar(unsigned char c) {
    return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' || c == '.' || c == ':';
}

std::string asciiLower(std::string s) {
    for (char& ch : s) if (ch >= 'A' && ch <= 'Z') ch = static_cast<char>(ch + ('a' - 'A'));
    return s;
}

std::string extractOrigin(const std::string& url) {
    const auto schemeEnd = url.find("://");
    if (schemeEnd == std::string::npos) return "";
    const std::string scheme = asciiLower(url.substr(0, schemeEnd));
    if (scheme != "http" && scheme != "https") return "";
    const std::size_t hostStart = schemeEnd + 3;
    std::size_t hostEnd = url.find_first_of("/?#\\", hostStart);
    if (hostEnd == std::string::npos) hostEnd = url.size();
    std::string authority = url.substr(hostStart, hostEnd - hostStart);
    const auto at = authority.rfind('@');
    if (at != std::string::npos) authority = authority.substr(at + 1);
    std::string host = asciiLower(authority);
    if (scheme == "http" && host.size() > 3 && host.compare(host.size() - 3, 3, ":80") == 0) host.resize(host.size() - 3);
    if (scheme == "https" && host.size() > 4 && host.compare(host.size() - 4, 4, ":443") == 0) host.resize(host.size() - 4);
    for (unsigned char c : host) {
        if (!isSpecialOriginChar(c) && c != '[' && c != ']') return "";
    }
    return scheme + "://" + host;
}

bool isSensitiveRedirectHeader(const std::string& name) {
    const std::string lower = asciiLower(name);
    return lower == "authorization" || lower == "proxy-authorization" || lower == "cookie";
}

ets::Result<ets::HttpClientResponse> performRequest(
        const std::string& initialMethod, const std::string& initialUrl,
        const std::vector<std::string>& names, const std::vector<std::string>& values,
        const std::string& initialBody, const ets::CancellationToken* token) {
    if (token && token->isCancelled()) {
        return ets::Result<ets::HttpClientResponse>::failure("AbortError: The operation was aborted");
    }
    if (initialMethod.empty() || hasForbiddenHeaderChar(initialMethod) || initialMethod.find(' ') != std::string::npos) {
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
    std::string method = initialMethod;
    std::string url = initialUrl;
    std::string body = initialBody;
    const std::string initialOrigin = extractOrigin(initialUrl);
    bool stripSensitive = false;

    for (int hop = 0; hop <= 5; ++hop) {
        CURL* h = ets::detail::makeEasyHandle(url, 30);
        if (!h) return ets::Result<ets::HttpClientResponse>::failure("curl_easy_init failed");
        curl_easy_setopt(h, CURLOPT_FOLLOWLOCATION, 0L);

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
            if (stripSensitive && isSensitiveRedirectHeader(names[at])) continue;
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
                : buffer.overflow
                    ? std::string("fetch response body exceeds limit")
                    : ("fetch " + method + " " + url + " failed: " + curl_easy_strerror(code));
            curl_easy_cleanup(h);
            return ets::Result<ets::HttpClientResponse>::failure(std::move(error));
        }

        long status = 0;
        curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status);
        const bool isRedirect = (status == 301 || status == 302 || status == 303 || status == 307 || status == 308);
        if (isRedirect) {
            char* redir = nullptr;
            curl_easy_getinfo(h, CURLINFO_REDIRECT_URL, &redir);
            std::string nextUrl = redir ? std::string(redir) : std::string();
            curl_easy_cleanup(h);
            if (nextUrl.empty()) {
                response.status_ = static_cast<int>(status);
                response.body_ = std::move(buffer.data);
                return ets::Result<ets::HttpClientResponse>::success(std::move(response));
            }
            if (hop == 5) {
                return ets::Result<ets::HttpClientResponse>::failure("fetch failed: too many redirects");
            }
            const std::string nextOrigin = extractOrigin(nextUrl);
            if (nextOrigin.empty()) {
                return ets::Result<ets::HttpClientResponse>::failure("fetch failed: unsupported redirect protocol");
            }
            if (nextOrigin != initialOrigin) stripSensitive = true;
            if (status == 303 || ((status == 301 || status == 302) && method == "POST")) {
                method = "GET";
                body.clear();
            }
            url = std::move(nextUrl);
            continue;
        }

        response.status_ = static_cast<int>(status);
        response.body_ = std::move(buffer.data);
        curl_easy_cleanup(h);
        return ets::Result<ets::HttpClientResponse>::success(std::move(response));
    }
    return ets::Result<ets::HttpClientResponse>::failure("fetch failed: too many redirects");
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
