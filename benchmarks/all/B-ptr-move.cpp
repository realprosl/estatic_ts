#include <cstdio>
#include <memory>
#include <utility>

struct Box {
  double value;
  explicit Box(double v) : value(v) {}
};

static std::unique_ptr<Box> makeBox(double v) { return std::make_unique<Box>(v); }

int main() {
  double acc = 0;
  for (int i = 0; i < 100000; ++i) {
    std::unique_ptr<Box> b = makeBox(i);
    std::unique_ptr<Box> b2 = std::move(b);
    acc += b2->value;
  }
  std::printf("%.0f\n", acc);
}
