#include <cstdio>

static double factorial(double n) { return n <= 1 ? 1 : n * factorial(n - 1); }

int main() {
  double acc = 0;
  for (int i = 1; i <= 12; ++i) acc += factorial(i);
  std::printf("%.0f\n", acc);
}
