// MD5, SHA-1, SHA-256 y SHA-512 propios (RFC 1321 y FIPS 180-4), y bytes al azar del sistema.
#pragma once
#include <array>
#include <bit>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <string>
#include <vector>
#include <unistd.h>
#if defined(__linux__)
#include <sys/random.h>
#endif

namespace ets_node {
namespace digest {

// El mensaje con su relleno: un 1, ceros y la longitud en bits al final.
inline std::string padded(std::string text, std::size_t block, std::size_t lengthBytes, bool big) {
    const std::uint64_t bits = static_cast<std::uint64_t>(text.size()) * 8; text += static_cast<char>(0x80);
    while (text.size() % block != block - lengthBytes) text += '\0';
    for (std::size_t at = 0; at < lengthBytes; ++at) { const std::size_t from = big ? lengthBytes - 1 - at : at; text += from < 8 ? static_cast<char>(bits >> (8 * from)) : '\0'; }
    return text;
}
template <typename Word> Word word(const std::string& text, std::size_t at, bool big) {
    Word out = 0; for (std::size_t k = 0; k < sizeof(Word); ++k) out |= static_cast<Word>(static_cast<unsigned char>(text[at + k])) << (8 * (big ? sizeof(Word) - 1 - k : k)); return out;
}
template <typename Word, std::size_t N> std::string bytes(const std::array<Word, N>& state, bool big) {
    std::string out; for (const Word value : state) for (std::size_t k = 0; k < sizeof(Word); ++k) out += static_cast<char>(value >> (8 * (big ? sizeof(Word) - 1 - k : k))); return out;
}
inline std::string md5(const std::string& input) {
    static const std::array<std::uint32_t, 64> sines = [] { std::array<std::uint32_t, 64> all{}; for (int k = 0; k < 64; ++k) all[k] = static_cast<std::uint32_t>(std::floor(std::fabs(std::sin(k + 1.0)) * 4294967296.0)); return all; }();
    static constexpr int shifts[4][4] = {{7, 12, 17, 22}, {5, 9, 14, 20}, {4, 11, 16, 23}, {6, 10, 15, 21}};
    std::array<std::uint32_t, 4> state{0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476}; const std::string text = padded(input, 64, 8, false);
    for (std::size_t block = 0; block < text.size(); block += 64) {
        std::uint32_t m[16]; for (int k = 0; k < 16; ++k) m[k] = word<std::uint32_t>(text, block + 4 * k, false);
        auto [a, b, c, d] = state;
        for (int k = 0; k < 64; ++k) {
            std::uint32_t f; int g;
            if (k < 16) { f = (b & c) | (~b & d); g = k; } else if (k < 32) { f = (d & b) | (~d & c); g = (5 * k + 1) % 16; } else if (k < 48) { f = b ^ c ^ d; g = (3 * k + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * k) % 16; }
            f += a + sines[k] + m[g]; a = d; d = c; c = b; b += std::rotl(f, shifts[k / 16][k % 4]);
        }
        state[0] += a; state[1] += b; state[2] += c; state[3] += d;
    }
    return bytes(state, false);
}
inline std::string sha1(const std::string& input) {
    std::array<std::uint32_t, 5> state{0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0}; const std::string text = padded(input, 64, 8, true);
    for (std::size_t block = 0; block < text.size(); block += 64) {
        std::uint32_t w[80]; for (int k = 0; k < 16; ++k) w[k] = word<std::uint32_t>(text, block + 4 * k, true);
        for (int k = 16; k < 80; ++k) w[k] = std::rotl(w[k - 3] ^ w[k - 8] ^ w[k - 14] ^ w[k - 16], 1);
        auto [a, b, c, d, e] = state;
        for (int k = 0; k < 80; ++k) {
            const std::uint32_t f = k < 20 ? (b & c) | (~b & d) : k < 40 ? b ^ c ^ d : k < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d; const std::uint32_t constant = k < 20 ? 0x5a827999 : k < 40 ? 0x6ed9eba1 : k < 60 ? 0x8f1bbcdc : 0xca62c1d6;
            const std::uint32_t next = std::rotl(a, 5) + f + e + constant + w[k]; e = d; d = c; c = std::rotl(b, 30); b = a; a = next;
        }
        state[0] += a; state[1] += b; state[2] += c; state[3] += d; state[4] += e;
    }
    return bytes(state, true);
}
// SHA-256 y SHA-512 son lo mismo con otro tamaño de palabra. Las constantes de SHA-256 son la mitad alta de las de SHA-512.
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
template <typename Word> std::string sha2(const std::string& input, std::array<Word, 8> state) {
    constexpr bool wide = sizeof(Word) == 8; constexpr int rounds = wide ? 80 : 64; constexpr std::size_t size = wide ? 128 : 64;
    constexpr int r[12] = {wide ? 1 : 7, wide ? 8 : 18, wide ? 7 : 3, wide ? 19 : 17, wide ? 61 : 19, wide ? 6 : 10, wide ? 14 : 6, wide ? 18 : 11, wide ? 41 : 25, wide ? 28 : 2, wide ? 34 : 13, wide ? 39 : 22};
    const std::string text = padded(input, size, size / 8, true);
    for (std::size_t block = 0; block < text.size(); block += size) {
        Word w[80]; for (int k = 0; k < 16; ++k) w[k] = word<Word>(text, block + sizeof(Word) * k, true);
        for (int k = 16; k < rounds; ++k) w[k] = w[k - 16] + (std::rotr(w[k - 15], r[0]) ^ std::rotr(w[k - 15], r[1]) ^ (w[k - 15] >> r[2])) + w[k - 7] + (std::rotr(w[k - 2], r[3]) ^ std::rotr(w[k - 2], r[4]) ^ (w[k - 2] >> r[5]));
        std::array<Word, 8> s = state;
        for (int k = 0; k < rounds; ++k) {
            const Word constant = wide ? static_cast<Word>(roots[k]) : static_cast<Word>(roots[k] >> 32);
            const Word first = s[7] + (std::rotr(s[4], r[6]) ^ std::rotr(s[4], r[7]) ^ std::rotr(s[4], r[8])) + ((s[4] & s[5]) ^ (~s[4] & s[6])) + constant + w[k];
            const Word second = (std::rotr(s[0], r[9]) ^ std::rotr(s[0], r[10]) ^ std::rotr(s[0], r[11])) + ((s[0] & s[1]) ^ (s[0] & s[2]) ^ (s[1] & s[2]));
            s = {static_cast<Word>(first + second), s[0], s[1], s[2], static_cast<Word>(s[3] + first), s[4], s[5], s[6]};
        }
        for (int k = 0; k < 8; ++k) state[k] += s[k];
    }
    return bytes(state, true);
}

}  // namespace digest

inline bool hashKnown(std::string name) { return name == "md5" || name == "sha1" || name == "sha256" || name == "sha512"; }
inline std::string hashBytes(std::string name, std::string input) {
    if (name == "md5") return digest::md5(input);
    if (name == "sha1") return digest::sha1(input);
    if (name == "sha256") return digest::sha2<std::uint32_t>(input, {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19});
    return digest::sha2<std::uint64_t>(input, {0x6a09e667f3bcc908, 0xbb67ae8584caa73b, 0x3c6ef372fe94f82b, 0xa54ff53a5f1d36f1, 0x510e527fade682d1, 0x9b05688c2b3e6c1f, 0x1f83d9abfb41bd6b, 0x5be0cd19137e2179});
}
inline std::string hmacBytes(std::string name, std::string key, std::string input) {
    const std::size_t block = name == "sha512" ? 128 : 64; if (key.size() > block) key = hashBytes(name, key); key.resize(block, '\0');
    std::string inner = key, outer = key; for (char& c : inner) c = static_cast<char>(c ^ 0x36); for (char& c : outer) c = static_cast<char>(c ^ 0x5c);
    return hashBytes(name, outer + hashBytes(name, inner + input));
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
