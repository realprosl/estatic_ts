#include <cstdio>
#include <string>

static std::string classify(double n) {
  if (n == 0) return "zero";
  else if (n == 1) return "one";
  else if (n == 2) return "two";
  else if (n == 3) return "three";
  else return "many";
}

int main() {
  double sum = 0;
  for (int i = 0; i < 1000000; ++i) {
    const std::string r = classify(i % 5);
    if (r == "zero") sum += 1;
    else if (r == "one") sum += 2;
    else if (r == "two") sum += 3;
    else if (r == "three") sum += 4;
    else sum += 5;
  }
  std::printf("%.0f\n", sum);
}
