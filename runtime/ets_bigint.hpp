#pragma once

// bigint de TypeScript (#237): entero con signo de precisión arbitraria.
// Magnitud en base 10^9 (little endian) para que toString sea directo;
// división truncada hacia cero como en JavaScript (el resto lleva el signo del
// dividendo). Dividir entre 0n termina el programa con un mensaje (RangeError).

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <ostream>
#include <string>
#include <vector>

namespace ets {

class BigInt {
public:
    static constexpr std::uint32_t base = 1000000000u;

    BigInt() = default;
    BigInt(long long value) {
        negative = value < 0;
        unsigned long long magnitude = negative ? 0ull - static_cast<unsigned long long>(value) : static_cast<unsigned long long>(value);
        while (magnitude > 0) { digits.push_back(static_cast<std::uint32_t>(magnitude % base)); magnitude /= base; }
    }
    explicit BigInt(const std::string& text) {
        std::size_t at = 0; bool minus = false;
        if (at < text.size() && (text[at] == '-' || text[at] == '+')) { minus = text[at] == '-'; at = at + 1; }
        std::string clean;
        for (; at < text.size(); at = at + 1) if (text[at] != '_') clean.push_back(text[at]);
        if (clean.size() > 2 && clean[0] == '0' && (clean[1] == 'x' || clean[1] == 'X' || clean[1] == 'o' || clean[1] == 'O' || clean[1] == 'b' || clean[1] == 'B')) {
            const int radix = (clean[1] == 'x' || clean[1] == 'X') ? 16 : (clean[1] == 'o' || clean[1] == 'O') ? 8 : 2;
            for (std::size_t k = 2; k < clean.size(); k = k + 1) {
                const char c = clean[k];
                const int digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
                if (digit < 0 || digit >= radix) { std::fprintf(stderr, "SyntaxError: Cannot convert %s to a BigInt\n", text.c_str()); std::exit(1); }
                multiplySmall(static_cast<std::uint32_t>(radix)); addSmall(static_cast<std::uint32_t>(digit));
            }
        } else {
            for (std::size_t end = clean.size(); end > 0;) {
                const std::size_t start = end >= 9 ? end - 9 : 0;
                digits.push_back(static_cast<std::uint32_t>(std::stoul(clean.substr(start, end - start))));
                end = start;
            }
        }
        trim(); negative = minus && !digits.empty();
    }

    // BigInt(x) desde un number: tiene que ser entero (como en JavaScript).
    static BigInt fromNumber(double value) {
        if (!std::isfinite(value) || std::floor(value) != value) { std::fprintf(stderr, "RangeError: %g no se puede convertir a bigint (no es un entero)\n", value); std::exit(1); }
        if (std::fabs(value) < 9.2e18) return BigInt(static_cast<long long>(value));
        char buffer[400]; std::snprintf(buffer, sizeof buffer, "%.0f", value); return BigInt(std::string(buffer));
    }

    std::string toString() const {
        if (digits.empty()) return "0";
        std::string out = negative ? "-" : ""; out += std::to_string(digits.back());
        char part[16];
        for (std::size_t k = digits.size() - 1; k-- > 0;) { std::snprintf(part, sizeof part, "%09u", digits[k]); out += part; }
        return out;
    }
    double toNumber() const { double result = 0; for (std::size_t k = digits.size(); k-- > 0;) result = result * base + digits[k]; return negative ? -result : result; }

    friend bool operator==(const BigInt& a, const BigInt& b) { return a.negative == b.negative && a.digits == b.digits; }
    friend bool operator!=(const BigInt& a, const BigInt& b) { return !(a == b); }
    friend bool operator<(const BigInt& a, const BigInt& b) {
        if (a.negative != b.negative) return a.negative;
        const int order = compareMagnitude(a, b); return a.negative ? order > 0 : order < 0;
    }
    friend bool operator>(const BigInt& a, const BigInt& b) { return b < a; }
    friend bool operator<=(const BigInt& a, const BigInt& b) { return !(b < a); }
    friend bool operator>=(const BigInt& a, const BigInt& b) { return !(a < b); }

    BigInt operator-() const { BigInt result = *this; if (!result.digits.empty()) result.negative = !result.negative; return result; }
    friend BigInt operator+(const BigInt& a, const BigInt& b) {
        if (a.negative == b.negative) { BigInt result = addMagnitude(a, b); result.negative = a.negative && !result.digits.empty(); return result; }
        if (compareMagnitude(a, b) >= 0) { BigInt result = subtractMagnitude(a, b); result.negative = a.negative && !result.digits.empty(); return result; }
        BigInt result = subtractMagnitude(b, a); result.negative = b.negative && !result.digits.empty(); return result;
    }
    friend BigInt operator-(const BigInt& a, const BigInt& b) { return a + (-b); }
    friend BigInt operator*(const BigInt& a, const BigInt& b) {
        BigInt result; if (a.digits.empty() || b.digits.empty()) return result;
        std::vector<unsigned long long> work(a.digits.size() + b.digits.size(), 0);
        for (std::size_t i = 0; i < a.digits.size(); i = i + 1) {
            unsigned long long carry = 0;
            for (std::size_t j = 0; j < b.digits.size() || carry; j = j + 1) {
                unsigned long long current = work[i + j] + carry + (j < b.digits.size() ? static_cast<unsigned long long>(a.digits[i]) * b.digits[j] : 0);
                work[i + j] = current % base; carry = current / base;
            }
        }
        for (unsigned long long digit : work) result.digits.push_back(static_cast<std::uint32_t>(digit));
        result.trim(); result.negative = a.negative != b.negative && !result.digits.empty(); return result;
    }
    friend BigInt operator/(const BigInt& a, const BigInt& b) { BigInt quotient, remainder; divide(a, b, quotient, remainder); return quotient; }
    friend BigInt operator%(const BigInt& a, const BigInt& b) { BigInt quotient, remainder; divide(a, b, quotient, remainder); return remainder; }
    friend std::ostream& operator<<(std::ostream& out, const BigInt& value) { return out << value.toString() << "n"; }

    std::size_t hash() const { std::size_t result = negative ? 1469598103u : 0u; for (std::uint32_t digit : digits) result = result * 1000003u ^ digit; return result; }

private:
    bool negative = false;
    std::vector<std::uint32_t> digits;

    void trim() { while (!digits.empty() && digits.back() == 0) digits.pop_back(); if (digits.empty()) negative = false; }
    void multiplySmall(std::uint32_t factor) {
        unsigned long long carry = 0;
        for (std::uint32_t& digit : digits) { unsigned long long current = static_cast<unsigned long long>(digit) * factor + carry; digit = static_cast<std::uint32_t>(current % base); carry = current / base; }
        while (carry) { digits.push_back(static_cast<std::uint32_t>(carry % base)); carry /= base; }
    }
    void addSmall(std::uint32_t value) {
        unsigned long long carry = value;
        for (std::size_t k = 0; carry && k < digits.size(); k = k + 1) { unsigned long long current = digits[k] + carry; digits[k] = static_cast<std::uint32_t>(current % base); carry = current / base; }
        if (carry) digits.push_back(static_cast<std::uint32_t>(carry));
    }
    static int compareMagnitude(const BigInt& a, const BigInt& b) {
        if (a.digits.size() != b.digits.size()) return a.digits.size() < b.digits.size() ? -1 : 1;
        for (std::size_t k = a.digits.size(); k-- > 0;) if (a.digits[k] != b.digits[k]) return a.digits[k] < b.digits[k] ? -1 : 1;
        return 0;
    }
    static BigInt addMagnitude(const BigInt& a, const BigInt& b) {
        BigInt result; std::uint32_t carry = 0;
        for (std::size_t k = 0; k < std::max(a.digits.size(), b.digits.size()) || carry; k = k + 1) {
            unsigned long long current = carry + (k < a.digits.size() ? a.digits[k] : 0) + (k < b.digits.size() ? b.digits[k] : 0);
            result.digits.push_back(static_cast<std::uint32_t>(current % base)); carry = static_cast<std::uint32_t>(current / base);
        }
        result.trim(); return result;
    }
    // |a| - |b| con |a| >= |b|.
    static BigInt subtractMagnitude(const BigInt& a, const BigInt& b) {
        BigInt result; long long borrow = 0;
        for (std::size_t k = 0; k < a.digits.size(); k = k + 1) {
            long long current = static_cast<long long>(a.digits[k]) - borrow - (k < b.digits.size() ? b.digits[k] : 0);
            borrow = current < 0 ? 1 : 0; if (current < 0) current += base;
            result.digits.push_back(static_cast<std::uint32_t>(current));
        }
        result.trim(); return result;
    }
    static void divide(const BigInt& a, const BigInt& b, BigInt& quotient, BigInt& remainder) {
        if (b.digits.empty()) { std::fprintf(stderr, "RangeError: división de bigint entre cero\n"); std::exit(1); }
        quotient = BigInt(); remainder = BigInt();
        BigInt divisor = b; divisor.negative = false;
        quotient.digits.assign(a.digits.size(), 0);
        for (std::size_t k = a.digits.size(); k-- > 0;) {
            remainder.digits.insert(remainder.digits.begin(), a.digits[k]); remainder.trim();
            std::uint32_t low = 0, high = base - 1;
            while (low < high) {
                const std::uint32_t middle = low + (high - low + 1) / 2;
                BigInt trial = divisor; trial.multiplySmall(middle);
                if (compareMagnitude(trial, remainder) <= 0) low = middle; else high = middle - 1;
            }
            BigInt product = divisor; product.multiplySmall(low);
            remainder = subtractMagnitude(remainder, product); quotient.digits[k] = low;
        }
        quotient.trim(); quotient.negative = a.negative != b.negative && !quotient.digits.empty();
        remainder.trim(); remainder.negative = a.negative && !remainder.digits.empty();
    }
};

inline BigInt bigint_pow(const BigInt& value, const BigInt& exponent) {
    if (exponent < BigInt(0)) { std::fprintf(stderr, "RangeError: el exponente de ** sobre bigint no puede ser negativo\n"); std::exit(1); }
    BigInt result(1), factor = value; long long remaining = static_cast<long long>(exponent.toNumber());
    while (remaining > 0) { if (remaining & 1) result = result * factor; factor = factor * factor; remaining >>= 1; }
    return result;
}
inline std::string bigint_toString(const BigInt& value) { return value.toString(); }
inline BigInt bigint_from(double value) { return BigInt::fromNumber(value); }
inline BigInt bigint_from(const std::string& value) { return BigInt(value); }
inline BigInt bigint_from(const BigInt& value) { return value; }

}  // namespace ets

template <>
struct std::hash<ets::BigInt> {
    std::size_t operator()(const ets::BigInt& value) const noexcept { return value.hash(); }
};
