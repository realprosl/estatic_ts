#include <cstdio>
#include <variant>

struct Ok { double value; };
struct Err { double code; };
using Res = std::variant<Ok, Err>;

static double describe(const Res& r) {
  if (std::holds_alternative<Ok>(r)) return std::get<Ok>(r).value;
  return 0 - std::get<Err>(r).code;
}

int main() {
  double sum = 0;
  for (int i = 0; i < 1000000; ++i) {
    if (i % 3 == 0) sum += describe(Ok{static_cast<double>(i)});
    else sum += describe(Err{static_cast<double>(i)});
  }
  std::printf("%.0f\n", sum);
}
