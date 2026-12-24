#include <cstdio>

static double trivial(double n) {
  if (n == 0) return n + 1;
  return n;
}

int main() {
  double sum = 0;
  for (int i = 0; i < 5000000; ++i) sum += trivial(i);
  std::printf("%.0f\n", sum);
}
