#include <cstddef>
#include <cstdio>
#include <vector>

int main() {
  double acc = 0;
  for (int i = 0; i < 1000; ++i) {
    std::vector<double> counts;
    for (int k = 0; k < 100; ++k) counts.push_back(0);
    // at(): el dialecto también comprueba el rango.
    const auto increment = [&counts](std::size_t idx) { counts.at(idx) = counts.at(idx) + 1; };
    for (int j = 0; j < 1000; ++j) increment(j % 100);
    for (int k = 0; k < 100; ++k) acc += counts.at(k);
  }
  std::printf("%.0f\n", acc);
}
