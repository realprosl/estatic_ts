// MD5, SHA-1, SHA-256 y SHA-512 en streaming real con OpenSSL EVP (con respaldo
// en streaming por bloques cuando no hay OpenSSL), y bytes al azar del sistema.
#pragma once
#include <algorithm>
#include <array>
#include <bit>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string>
#include <vector>
#include <unistd.h>
#if defined(__linux__)
#include <sys/random.h>
#endif
#if __has_include(<openssl/evp.h>) && !defined(ETS_NODE_CRYPTO_NO_OPENSSL)
#define ETS_NODE_CRYPTO_OPENSSL 1
#include <openssl/evp.h>
#else
#define ETS_NODE_CRYPTO_OPENSSL 0
#endif

namespace ets_node {

inline bool hashKnown(std::string name) { return name == "md5" || name == "sha1" || name == "sha256" || name == "sha512"; }

#if ETS_NODE_CRYPTO_OPENSSL

struct StreamHashState {
    const EVP_MD* md = nullptr;
    EVP_MD_CTX* ctx = nullptr;
    bool isHmac = false;
    std::string outerKey;

    static const EVP_MD* resolveMd(const std::string& name) noexcept {
        if (name == "md5") return ::EVP_md5();
        if (name == "sha1") return ::EVP_sha1();
        if (name == "sha256") return ::EVP_sha256();
        return ::EVP_sha512();
    }
    static std::string oneShot(const EVP_MD* algo, const void* data, std::size_t size) {
        EVP_MD_CTX* tmp = ::EVP_MD_CTX_new();
        if (!tmp) std::abort();
        unsigned char digest[EVP_MAX_MD_SIZE];
        unsigned int len = 0;
        const bool ok = ::EVP_DigestInit_ex(tmp, algo, nullptr) == 1 &&
                        (size == 0 || ::EVP_DigestUpdate(tmp, data, size) == 1) &&
                        ::EVP_DigestFinal_ex(tmp, digest, &len) == 1;
        ::EVP_MD_CTX_free(tmp);
        if (!ok) std::abort();
        return std::string(reinterpret_cast<const char*>(digest), len);
    }

    StreamHashState(const std::string& name, bool hasKey, std::string key)
        : md(resolveMd(name)), ctx(::EVP_MD_CTX_new()), isHmac(hasKey) {
        if (!ctx || !md || ::EVP_DigestInit_ex(ctx, md, nullptr) != 1) std::abort();
        if (hasKey) {
            const std::size_t block = name == "sha512" ? 128 : 64;
            if (key.size() > block) key = oneShot(md, key.data(), key.size());
            key.resize(block, '\0');
            std::string inner = key;
            outerKey = std::move(key);
            for (char& c : inner) c = static_cast<char>(c ^ 0x36);
            for (char& c : outerKey) c = static_cast<char>(c ^ 0x5c);
            if (::EVP_DigestUpdate(ctx, inner.data(), inner.size()) != 1) std::abort();
        }
    }
    StreamHashState(const StreamHashState&) = delete;
    StreamHashState& operator=(const StreamHashState&) = delete;
    ~StreamHashState() { if (ctx) ::EVP_MD_CTX_free(ctx); }

    void update(const std::string& chunk) {
        if (!ctx || chunk.empty()) return;
        if (::EVP_DigestUpdate(ctx, chunk.data(), chunk.size()) != 1) std::abort();
    }
    std::string finish() {
        if (!ctx) return {};
        unsigned char out[EVP_MAX_MD_SIZE];
        unsigned int len = 0;
        if (::EVP_DigestFinal_ex(ctx, out, &len) != 1) std::abort();
        if (isHmac) {
            unsigned char inner[EVP_MAX_MD_SIZE];
            std::memcpy(inner, out, len);
            const unsigned int innerLen = len;
            if (::EVP_DigestInit_ex(ctx, md, nullptr) != 1 ||
                ::EVP_DigestUpdate(ctx, outerKey.data(), outerKey.size()) != 1 ||
                ::EVP_DigestUpdate(ctx, inner, innerLen) != 1 ||
                ::EVP_DigestFinal_ex(ctx, out, &len) != 1) {
                std::abort();
            }
        }
        ::EVP_MD_CTX_free(ctx);
        ctx = nullptr;
        return std::string(reinterpret_cast<const char*>(out), len);
    }
};

#else

namespace digest {

template <typename Word> Word word(const unsigned char* data, std::size_t at, bool big) {
    Word out = 0;
    for (std::size_t k = 0; k < sizeof(Word); ++k) out |= static_cast<Word>(data[at + k]) << (8 * (big ? sizeof(Word) - 1 - k : k));
    return out;
}
template <typename Word, std::size_t N> std::string bytes(const std::array<Word, N>& state, bool big) {
    std::string out; out.reserve(sizeof(Word) * N);
    for (const Word value : state) for (std::size_t k = 0; k < sizeof(Word); ++k) out += static_cast<char>(value >> (8 * (big ? sizeof(Word) - 1 - k : k)));
    return out;
}
inline constexpr std::uint64_t roots[80] = {
    0x428a2f98d728ae22, 0x7137449123ef65cd, 0xb5c0fbcfec4d3b2f, 0xe9b5dba58189dbbc, 0x3956c25bf348b538, 0x59f111f1b605d019, 0x923f82a4af194f9b, 0xab1c5ed5da6d8118,
    0xd807aa98a3030242, 0x12835b0145706fbe, 0x243185be4ee4b28c, 0x550c7dc3d5ffb4e2, 0x72be5d74f27b896f, 0x80deb1fe3b1696b1, 0x9bdc06a725c71235, 0xc19bf174cf692694,
    0xe49b69c19ef14ad2, 0xefbe4786384f25e3, 0x0fc19dc68b8cd5b5, 0x240ca1cc77ac9c65, 0x2de92c6f592b0275, 0x4a7484aa6ea6e483, 0x5cb0a9dcbd41fbd4, 0x76f988da831153b5,
    0x983e5152ee66dfab, 0xa831c66d2db43210, 0xb00327c898fb213f, 0xbf597fc7beef0ee4, 0xc6e00bf33da88fc2, 0xd5a79147930aa725, 0x06ca6351e003826f, 0x142929670a0e6e70,
    0x27b70a8546d22ffc, 0x2e1b21385c26c926, 0x4d2c6dfc5ac42aed, 0x53380d139d95b3df, 0x650a73548baf63de, 0x766a0abb3c77b2a8, 0x81c2c92e47edaee6, 0x92722c851482353b,
    0xa2bfe8a14cf10364, 0xa81a664bbc423001, 0xc24b8b70d0f89791, 0xc76c51a30654be30, 0xd192e819d6ef5218, 0xd69906245565a910, 0xf40e35855771202a, 0x106aa07032bbd1b8,
    0x19a4c116b8d2d0c8, 0x1e376c085141ab53, 0x2748774cdf8eeb99, 0x34b0bcb5e19b48a8, 0x391c0cb3c5c95a63, 0x4ed8aa4ae3418acb, 0x5b9cca4f7763e373, 0x682e6ff3d6b2b8a3,
    0x748f82ee5defb2fc, 0x78a5636f43172f60, 0x84c87814a1f0ab72, 0x8cc702081a6439ec, 0x90befffa23631e28, 0xa4506cebde82bde9, 0xbef9a3f7b2c67915, 0xc67178f2e372532b,
    0xca273eceea26619c, 0xd186b8c721c0c207, 0xeada7dd6cde0eb1e, 0xf57d4f7fee6ed178, 0x06f067aa72176fba, 0x0a637dc5a2c898a6, 0x113f9804bef90dae, 0x1b710b35131c471b,
    0x28db77f523047d84, 0x32caab7b40c72493, 0x3c9ebe0a15c9bebc, 0x431d67c49c100d4c, 0x4cc5d4becb3e42b6, 0x597f299cfc657e2a, 0x5fcb6fab3ad6faec, 0x6c44198c4a475817};

struct SoftwareHash {
    enum Kind { Md5, Sha1, Sha256, Sha512 } kind;
    std::array<std::uint32_t, 8> s32{};
    std::array<std::uint64_t, 8> s64{};
    std::array<unsigned char, 128> buf{};
    std::size_t buffered = 0;
    std::uint64_t totalBytes = 0;

    explicit SoftwareHash(const std::string& name)
        : kind(name == "md5" ? Md5 : name == "sha1" ? Sha1 : name == "sha256" ? Sha256 : Sha512) {
        reset();
    }
    std::size_t blockSize() const noexcept { return kind == Sha512 ? 128 : 64; }
    void reset() {
        buffered = 0; totalBytes = 0;
        if (kind == Md5) s32 = {0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0, 0, 0, 0};
        else if (kind == Sha1) s32 = {0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0, 0, 0, 0};
        else if (kind == Sha256) s32 = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
        else s64 = {0x6a09e667f3bcc908, 0xbb67ae8584caa73b, 0x3c6ef372fe94f82b, 0xa54ff53a5f1d36f1, 0x510e527fade682d1, 0x9b05688c2b3e6c1f, 0x1f83d9abfb41bd6b, 0x5be0cd19137e2179};
    }
    void compress(const unsigned char* block) {
        if (kind == Md5) {
            static const std::array<std::uint32_t, 64> sines = [] { std::array<std::uint32_t, 64> all{}; for (int k = 0; k < 64; ++k) all[k] = static_cast<std::uint32_t>(std::floor(std::fabs(std::sin(k + 1.0)) * 4294967296.0)); return all; }();
            static constexpr int shifts[4][4] = {{7, 12, 17, 22}, {5, 9, 14, 20}, {4, 11, 16, 23}, {6, 10, 15, 21}};
            std::uint32_t m[16]; for (int k = 0; k < 16; ++k) m[k] = word<std::uint32_t>(block, 4 * k, false);
            std::uint32_t a = s32[0], b = s32[1], c = s32[2], d = s32[3];
            for (int k = 0; k < 64; ++k) {
                std::uint32_t f; int g;
                if (k < 16) { f = (b & c) | (~b & d); g = k; } else if (k < 32) { f = (d & b) | (~d & c); g = (5 * k + 1) % 16; } else if (k < 48) { f = b ^ c ^ d; g = (3 * k + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * k) % 16; }
                f += a + sines[k] + m[g]; a = d; d = c; c = b; b += std::rotl(f, shifts[k / 16][k % 4]);
            }
            s32[0] += a; s32[1] += b; s32[2] += c; s32[3] += d;
        } else if (kind == Sha1) {
            std::uint32_t w[80]; for (int k = 0; k < 16; ++k) w[k] = word<std::uint32_t>(block, 4 * k, true);
            for (int k = 16; k < 80; ++k) w[k] = std::rotl(w[k - 3] ^ w[k - 8] ^ w[k - 14] ^ w[k - 16], 1);
            std::uint32_t a = s32[0], b = s32[1], c = s32[2], d = s32[3], e = s32[4];
            for (int k = 0; k < 80; ++k) {
                const std::uint32_t f = k < 20 ? (b & c) | (~b & d) : k < 40 ? b ^ c ^ d : k < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
                const std::uint32_t constant = k < 20 ? 0x5a827999 : k < 40 ? 0x6ed9eba1 : k < 60 ? 0x8f1bbcdc : 0xca62c1d6;
                const std::uint32_t next = std::rotl(a, 5) + f + e + constant + w[k]; e = d; d = c; c = std::rotl(b, 30); b = a; a = next;
            }
            s32[0] += a; s32[1] += b; s32[2] += c; s32[3] += d; s32[4] += e;
        } else if (kind == Sha256) {
            std::uint32_t w[64]; for (int k = 0; k < 16; ++k) w[k] = word<std::uint32_t>(block, 4 * k, true);
            for (int k = 16; k < 64; ++k) w[k] = w[k - 16] + (std::rotr(w[k - 15], 7) ^ std::rotr(w[k - 15], 18) ^ (w[k - 15] >> 3)) + w[k - 7] + (std::rotr(w[k - 2], 17) ^ std::rotr(w[k - 2], 19) ^ (w[k - 2] >> 10));
            auto s = s32;
            for (int k = 0; k < 64; ++k) {
                const std::uint32_t first = s[7] + (std::rotr(s[4], 6) ^ std::rotr(s[4], 11) ^ std::rotr(s[4], 25)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + static_cast<std::uint32_t>(roots[k] >> 32) + w[k];
                const std::uint32_t second = (std::rotr(s[0], 2) ^ std::rotr(s[0], 13) ^ std::rotr(s[0], 22)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]));
                s = {first + second, s[0], s[1], s[2], s[3] + first, s[4], s[5], s[6]};
            }
            for (int k = 0; k < 8; ++k) s32[k] += s[k];
        } else {
            std::uint64_t w[80]; for (int k = 0; k < 16; ++k) w[k] = word<std::uint64_t>(block, 8 * k, true);
            for (int k = 16; k < 80; ++k) w[k] = w[k - 16] + (std::rotr(w[k - 15], 1) ^ std::rotr(w[k - 15], 8) ^ (w[k - 15] >> 7)) + w[k - 7] + (std::rotr(w[k - 2], 19) ^ std::rotr(w[k - 2], 61) ^ (w[k - 2] >> 6));
            auto s = s64;
            for (int k = 0; k < 80; ++k) {
                const std::uint64_t first = s[7] + (std::rotr(s[4], 14) ^ std::rotr(s[4], 18) ^ std::rotr(s[4], 41)) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + roots[k] + w[k];
                const std::uint64_t second = (std::rotr(s[0], 28) ^ std::rotr(s[0], 34) ^ std::rotr(s[0], 39)) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]));
                s = {first + second, s[0], s[1], s[2], s[3] + first, s[4], s[5], s[6]};
            }
            for (int k = 0; k < 8; ++k) s64[k] += s[k];
        }
    }
    void update(const unsigned char* data, std::size_t size) {
        const std::size_t bs = blockSize();
        totalBytes += size;
        std::size_t offset = 0;
        if (buffered > 0) {
            const std::size_t take = std::min(bs - buffered, size);
            std::memcpy(buf.data() + buffered, data, take);
            buffered += take; offset += take;
            if (buffered == bs) { compress(buf.data()); buffered = 0; }
        }
        while (offset + bs <= size) { compress(data + offset); offset += bs; }
        if (offset < size) { buffered = size - offset; std::memcpy(buf.data(), data + offset, buffered); }
    }
    std::string finish() {
        const std::size_t bs = blockSize();
        const std::size_t lenBytes = kind == Sha512 ? 16 : 8;
        const bool big = kind != Md5;
        const std::uint64_t bits = totalBytes * 8;
        buf[buffered++] = 0x80;
        if (buffered > bs - lenBytes) {
            std::memset(buf.data() + buffered, 0, bs - buffered);
            compress(buf.data());
            buffered = 0;
        }
        std::memset(buf.data() + buffered, 0, bs - lenBytes - buffered);
        for (std::size_t at = 0; at < lenBytes; ++at) {
            const std::size_t from = big ? lenBytes - 1 - at : at;
            buf[bs - lenBytes + at] = from < 8 ? static_cast<unsigned char>(bits >> (8 * from)) : 0;
        }
        compress(buf.data());
        if (kind == Md5) return bytes<std::uint32_t, 4>({s32[0], s32[1], s32[2], s32[3]}, false);
        if (kind == Sha1) return bytes<std::uint32_t, 5>({s32[0], s32[1], s32[2], s32[3], s32[4]}, true);
        if (kind == Sha256) return bytes(s32, true);
        return bytes(s64, true);
    }
};

}  // namespace digest

struct StreamHashState {
    digest::SoftwareHash core;
    bool isHmac = false;
    std::string outerKey;

    StreamHashState(const std::string& name, bool hasKey, std::string key)
        : core(name), isHmac(hasKey) {
        if (hasKey) {
            const std::size_t block = core.blockSize();
            if (key.size() > block) {
                digest::SoftwareHash kh(name);
                kh.update(reinterpret_cast<const unsigned char*>(key.data()), key.size());
                key = kh.finish();
            }
            key.resize(block, '\0');
            std::string inner = key;
            outerKey = std::move(key);
            for (char& c : inner) c = static_cast<char>(c ^ 0x36);
            for (char& c : outerKey) c = static_cast<char>(c ^ 0x5c);
            core.update(reinterpret_cast<const unsigned char*>(inner.data()), inner.size());
        }
    }
    void update(const std::string& chunk) {
        if (!chunk.empty()) core.update(reinterpret_cast<const unsigned char*>(chunk.data()), chunk.size());
    }
    std::string finish() {
        std::string res = core.finish();
        if (isHmac) {
            core.reset();
            core.update(reinterpret_cast<const unsigned char*>(outerKey.data()), outerKey.size());
            core.update(reinterpret_cast<const unsigned char*>(res.data()), res.size());
            res = core.finish();
        }
        return res;
    }
};

#endif

struct HasherClosure {
    std::shared_ptr<StreamHashState> state;
    std::string operator()(const std::string& chunk, bool finish) const {
        if (finish) return state->finish();
        state->update(chunk);
        return {};
    }
};

inline HasherClosure makeHasher(std::string name, bool hasKey, std::string key) {
    return HasherClosure{std::make_shared<StreamHashState>(name, hasKey, std::move(key))};
}

inline std::string randomBytes(double count) {
    std::string out(static_cast<std::size_t>(count), '\0');
    for (std::size_t at = 0; at < out.size(); at += 256) if (::getentropy(out.data() + at, std::min<std::size_t>(256, out.size() - at)) != 0) std::abort();
    return out;
}
inline bool timingSafeEqual(const std::string& a, const std::string& b) {
    if (a.size() != b.size()) return false;
    volatile unsigned char diff = 0;
    for (std::size_t at = 0; at < a.size(); ++at) {
        diff = static_cast<unsigned char>(diff | (static_cast<unsigned char>(a[at]) ^ static_cast<unsigned char>(b[at])));
    }
    return diff == 0;
}

}  // namespace ets_node
