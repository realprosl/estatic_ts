#include <cstdio>
#include <optional>

int main() {
  double acc = 0;
  for (int i = 0; i < 1000000; ++i) {
    const std::optional<double> opt = i;
    acc += opt.value_or(-1);
  }
  std::printf("%.0f\n", acc);
}
