// node/readline.ts: la entrada estándar, línea a línea.
#pragma once
#include <iostream>
#include <string>
#include <vector>

namespace ets_node {

// La siguiente línea sin su salto, o un array vacío al acabar la entrada.
inline std::vector<std::string> readInputLine() {
    std::cout.flush(); std::string line; if (!std::getline(std::cin, line)) return {};
    if (!line.empty() && line.back() == '\r') line.pop_back();
    return {line};
}

inline void writeOutput(std::string text) { std::cout << text << std::flush; }

}  // namespace ets_node
