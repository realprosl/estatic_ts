// Benchmark de referencia en C++ usando std::regex (g++ -std=c++20 -O2).
#include <chrono>
#include <cstdio>
#include <regex>
#include <string>
#include <vector>

using Clock = std::chrono::steady_clock;

static double ms(Clock::time_point t0, Clock::time_point t1) {
    return std::chrono::duration<double, std::milli>(t1 - t0).count();
}

int main() {
    // 1. Validación de email (100 000 comprobaciones)
    std::vector<std::string> emails = {
        "alice.smith@example.com",
        "not-an-email",
        "bob+tag@sub.domain.org",
        "bad space@domain.com",
        "user123@company.es",
        "@missing.local",
        "ok_user@service.io",
        "missing-dot@localhost",
    };
    {
        std::regex re(R"(^[^@\s]+@[^@\s]+\.\w+$)", std::regex::ECMAScript);
        auto t0 = Clock::now();
        int64_t hits = 0;
        for (int i = 0; i < 100000; ++i) {
            if (std::regex_search(emails[i & 7], re)) hits += 1;
        }
        auto t1 = Clock::now();
        std::printf("email_100k: %.2f ms (hits=%lld)\n", ms(t0, t1), (long long)hits);
    }

    // 2. Extracción de fechas en logs (500 líneas x 100 reps = 50 000 fechas)
    std::string logText;
    for (int i = 0; i < 500; ++i) {
        logText += "[INFO] evento #" + std::to_string(i) + " fecha=2026-12-" + (i % 28 < 9 ? "0" : "") + std::to_string((i % 28) + 1) + " ok\n";
    }
    {
        std::regex re(R"((\d{4})-(\d{2})-(\d{2}))", std::regex::ECMAScript);
        auto t0 = Clock::now();
        int64_t count = 0;
        for (int r = 0; r < 50; ++r) {
            for (auto it = std::sregex_iterator(logText.begin(), logText.end(), re); it != std::sregex_iterator(); ++it) {
                count += static_cast<int64_t>((*it)[1].length() + (*it)[2].length() + (*it)[3].length());
            }
        }
        auto t1 = Clock::now();
        std::printf("dates_25k: %.2f ms (check=%lld)\n", ms(t0, t1), (long long)count);
    }

    // 3. Búsqueda de prefijo literal + captura: function\s+(\w+) en texto de ~120 KB x 30
    std::string srcText;
    for (int i = 0; i < 1200; ++i) {
        srcText += "const value_" + std::to_string(i) + " = 42; // comentario de relleno suficientemente largo para simular codigo\n";
        if (i % 10 == 0) srcText += "export function handler_" + std::to_string(i) + "(arg: string) { return arg; }\n";
    }
    {
        std::regex re(R"(function\s+(\w+))", std::regex::ECMAScript);
        auto t0 = Clock::now();
        int64_t count = 0;
        for (int r = 0; r < 30; ++r) {
            for (auto it = std::sregex_iterator(srcText.begin(), srcText.end(), re); it != std::sregex_iterator(); ++it) {
                count += static_cast<int64_t>((*it)[1].length());
            }
        }
        auto t1 = Clock::now();
        std::printf("keyword_scan: %.2f ms (check=%lld)\n", ms(t0, t1), (long long)count);
    }

    // 4. Reemplazo global literal: /error/g -> "WARN" en ~100 KB x 30
    std::string repText;
    for (int i = 0; i < 1500; ++i) {
        repText += "line " + std::to_string(i) + ": status ok; error code 500; retrying...\n";
    }
    {
        std::regex re("error", std::regex::ECMAScript);
        auto t0 = Clock::now();
        int64_t totalLen = 0;
        for (int r = 0; r < 30; ++r) {
            std::string out = std::regex_replace(repText, re, "WARN");
            totalLen += static_cast<int64_t>(out.size());
        }
        auto t1 = Clock::now();
        std::printf("literal_replace: %.2f ms (check=%lld)\n", ms(t0, t1), (long long)totalLen);
    }

    // 5. ReDoS: /(a+)+b/ sobre "a"*22 + "c" (22 para que std::regex no tarde horas)
    {
        std::string evil(22, 'a');
        evil += 'c';
        std::regex re("(a+)+b", std::regex::ECMAScript);
        auto t0 = Clock::now();
        bool m = std::regex_search(evil, re);
        auto t1 = Clock::now();
        std::printf("redos_22: %.2f ms (matched=%d)\n", ms(t0, t1), m ? 1 : 0);
    }
    return 0;
}
