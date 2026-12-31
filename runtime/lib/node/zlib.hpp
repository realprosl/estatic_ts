// runtime/lib/node/zlib.hpp — Compresión y descompresión gzip/deflate/raw sobre zlib.
// Salida en bloques de 16 KiB sin copias cuadráticas y RAII estricto sobre z_stream.
#pragma once

#include <cstdint>
#include <string>
#include <zlib.h>

#include "runtime/ets_result.hpp"

namespace ets_node {

namespace zlib_detail {

struct DeflateGuard {
    z_stream strm{};
    bool active = false;
    ~DeflateGuard() { if (active) ::deflateEnd(&strm); }
};

struct InflateGuard {
    z_stream strm{};
    bool active = false;
    ~InflateGuard() { if (active) ::inflateEnd(&strm); }
};

constexpr std::size_t kMaxDecompressBytes = 64u * 1024u * 1024u;

inline ets::Result<std::string> compressWithWindow(const std::string& input, int windowBits, int level) {
    if (input.size() > 0xffffffffu) {
        return ets::Result<std::string>::failure("zlib input too large");
    }
    DeflateGuard guard;
    if (::deflateInit2(&guard.strm, level, Z_DEFLATED, windowBits, 8, Z_DEFAULT_STRATEGY) != Z_OK) {
        return ets::Result<std::string>::failure("zlib deflateInit2 failed");
    }
    guard.active = true;

    guard.strm.next_in = reinterpret_cast<Bytef*>(const_cast<char*>(input.data()));
    guard.strm.avail_in = static_cast<uInt>(input.size());

    std::string out;
    out.reserve(input.size() / 2 + 32);
    char chunk[16384];

    int ret = Z_OK;
    do {
        guard.strm.next_out = reinterpret_cast<Bytef*>(chunk);
        guard.strm.avail_out = static_cast<uInt>(sizeof(chunk));
        ret = ::deflate(&guard.strm, Z_FINISH);
        if (ret != Z_OK && ret != Z_STREAM_END && ret != Z_BUF_ERROR) {
            return ets::Result<std::string>::failure("zlib deflate failed");
        }
        const std::size_t produced = sizeof(chunk) - guard.strm.avail_out;
        if (produced > 0) out.append(chunk, produced);
    } while (ret != Z_STREAM_END);

    return ets::Result<std::string>::success(std::move(out));
}

inline ets::Result<std::string> decompressWithWindow(const std::string& input, int windowBits, std::size_t maxBytes = kMaxDecompressBytes) {
    if (input.size() > 0xffffffffu) {
        return ets::Result<std::string>::failure("zlib input too large");
    }
    InflateGuard guard;
    if (::inflateInit2(&guard.strm, windowBits) != Z_OK) {
        return ets::Result<std::string>::failure("zlib inflateInit2 failed");
    }
    guard.active = true;

    guard.strm.next_in = reinterpret_cast<Bytef*>(const_cast<char*>(input.data()));
    guard.strm.avail_in = static_cast<uInt>(input.size());

    std::string out;
    const std::size_t initialCap = input.size() < maxBytes / 2 ? input.size() * 2 + 64 : maxBytes;
    out.reserve(initialCap < 65536u ? initialCap : 65536u);
    char chunk[16384];

    int ret = Z_OK;
    do {
        guard.strm.next_out = reinterpret_cast<Bytef*>(chunk);
        guard.strm.avail_out = static_cast<uInt>(sizeof(chunk));
        ret = ::inflate(&guard.strm, Z_NO_FLUSH);
        if (ret == Z_NEED_DICT || ret == Z_DATA_ERROR || ret == Z_MEM_ERROR || ret == Z_STREAM_ERROR) {
            return ets::Result<std::string>::failure(
                guard.strm.msg ? std::string(guard.strm.msg) : "incorrect header check");
        }
        const std::size_t produced = sizeof(chunk) - guard.strm.avail_out;
        if (produced > 0) {
            if (produced > maxBytes || out.size() > maxBytes - produced) {
                return ets::Result<std::string>::failure("zlib decompressed output exceeds limit");
            }
            out.append(chunk, produced);
        }
        if (ret == Z_BUF_ERROR && produced == 0) {
            return ets::Result<std::string>::failure("unexpected end of file");
        }
    } while (ret != Z_STREAM_END);

    return ets::Result<std::string>::success(std::move(out));
}

}  // namespace zlib_detail

inline ets::Result<std::string> gzipSync(const std::string& data, double level) {
    return zlib_detail::compressWithWindow(data, 15 + 16, static_cast<int>(level));
}

inline ets::Result<std::string> gunzipSync(const std::string& data) {
    return zlib_detail::decompressWithWindow(data, 15 + 32);
}

inline ets::Result<std::string> deflateSync(const std::string& data, double level) {
    return zlib_detail::compressWithWindow(data, 15, static_cast<int>(level));
}

inline ets::Result<std::string> inflateSync(const std::string& data) {
    return zlib_detail::decompressWithWindow(data, 15);
}

inline ets::Result<std::string> deflateRawSync(const std::string& data, double level) {
    return zlib_detail::compressWithWindow(data, -15, static_cast<int>(level));
}

inline ets::Result<std::string> inflateRawSync(const std::string& data) {
    return zlib_detail::decompressWithWindow(data, -15);
}

}  // namespace ets_node
