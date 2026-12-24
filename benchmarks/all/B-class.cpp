#include <cstdio>

struct Point {
  double x, y;
  Point(double x, double y) : x(x), y(y) {}
  double sum() const { return x + y; }
  double scale(double k) const { return x * k + y * k; }
};

static Point makePoint(double i) { return Point(i, i * 2); }

int main() {
  double acc = 0;
  for (int i = 0; i < 100000; ++i) {
    const Point p = makePoint(i);
    acc = acc + p.sum() + p.scale(0.5);
  }
  std::printf("%.0f\n", acc);
}
