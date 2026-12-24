#include <cstdio>
#include <string>
#include <variant>

static double n = 0;
static double s = 0;

static void dispatch(const std::variant<double, std::string>& v) {
  if (std::holds_alternative<double>(v)) n += 1;
  else s += 1;
}

int main() {
  for (int i = 0; i < 1000000; ++i) {
    if (i % 2 == 0) dispatch(static_cast<double>(i));
    else dispatch("x");
  }
  std::printf("%.0f\n", n + s);
}
