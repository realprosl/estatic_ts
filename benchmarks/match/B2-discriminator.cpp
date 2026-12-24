#include <charconv>
#include <cstdio>
#include <string>
#include <utility>

struct Shape {
  std::string kind;
  double area;
  Shape(std::string k, double a) : kind(std::move(k)), area(a) {}
};

static std::string text(double n) {
  char buffer[32];
  const auto end = std::to_chars(buffer, buffer + sizeof buffer, n).ptr;
  return std::string(buffer, end);
}

static std::string areaKind(const Shape& s) {
  if (s.kind == "circle") return "circle:" + text(s.area);
  else if (s.kind == "square") return "square:" + text(s.area);
  else if (s.kind == "triangle") return "triangle:" + text(s.area);
  else if (s.kind == "hexagon") return "hexagon:" + text(s.area);
  else return "other:" + text(s.area);
}

int main() {
  double sum = 0;
  for (int i = 0; i < 1000000; ++i) {
    const std::string k = i % 5 == 0 ? "circle" : i % 5 == 1 ? "square" : i % 5 == 2 ? "triangle" : i % 5 == 3 ? "hexagon" : "other";
    const Shape s(k, 1.0);
    const std::string r = areaKind(s);
    if (r == "circle:1") sum += 1;
    else if (r == "square:1") sum += 2;
    else if (r == "triangle:1") sum += 3;
    else if (r == "hexagon:1") sum += 4;
    else sum += 5;
  }
  std::printf("%.0f\n", sum);
}
