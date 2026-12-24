#include <cstdio>
#include <utility>

template <typename T>
struct Box {
  T value;
  explicit Box(T v) : value(std::move(v)) {}
};

int main() {
  double acc = 0;
  for (int i = 0; i < 100000; ++i) {
    Box<double> b(i);
    b.value = i + 1;
    acc += b.value;
  }
  std::printf("%.0f\n", acc);
}
