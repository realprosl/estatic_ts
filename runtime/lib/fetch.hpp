// Soporte en C++ de estatic:fetch (#292): petición HTTP/HTTPS con libcurl en el
// pool bloqueante del bucle de eventos, con soporte de cancelación vía CancellationToken.
#pragma once
#include "runtime/ets_api.hpp"
#include <string>
#include <vector>
#include "runtime/ets_http_curl_async.hpp"

namespace ets_fetch_lib {

ETS_API ets::Result<ets::HttpClientResponse> requestSync(const std::string& method, const std::string& url,
        const std::vector<std::string>& names, const std::vector<std::string>& values, const std::string& body);
ETS_API ets::Result<ets::HttpClientResponse> requestSyncWithToken(const std::string& method, const std::string& url,
        const std::vector<std::string>& names, const std::vector<std::string>& values, const std::string& body,
        ets::CancellationToken token);
ETS_API ets::Task<ets::Result<ets::HttpClientResponse>> request(std::string method, std::string url,
        std::vector<std::string> names, std::vector<std::string> values, std::string body);
ETS_API ets::Task<ets::Result<ets::HttpClientResponse>> requestWithToken(std::string method, std::string url,
        std::vector<std::string> names, std::vector<std::string> values, std::string body,
        ets::CancellationToken token);

inline double status(const ets::HttpClientResponse& response) { return response.status_code(); }
inline std::string body(const ets::HttpClientResponse& response) { return response.body_str(); }
inline std::vector<std::string> headerNames(const ets::HttpClientResponse& response) {
    std::vector<std::string> out;
    out.reserve(response.headers_.size());
    for (const auto& item : response.headers_) out.push_back(item.first);
    return out;
}
inline std::vector<std::string> headerValues(const ets::HttpClientResponse& response) {
    std::vector<std::string> out;
    out.reserve(response.headers_.size());
    for (const auto& item : response.headers_) out.push_back(item.second);
    return out;
}

}  // namespace ets_fetch_lib

#if !defined(ETS_RUNTIME_PRECOMPILED)
#include "runtime/lib/fetch.cpp"
#endif
