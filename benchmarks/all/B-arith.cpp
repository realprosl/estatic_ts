#include <cstdio>

int main() {
  double acc = 0;
  for (int i = 0; i < 10000000; ++i) {
    const double x = i;
    acc = acc + x * 1.5 - x / 3 + x * x;
  }
  std::printf("%.0f\n", acc);
}
