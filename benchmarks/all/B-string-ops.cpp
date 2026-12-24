#include <charconv>
#include <cstdio>
#include <string>

static std::string text(double n) {
  char buffer[32];
  const auto end = std::to_chars(buffer, buffer + sizeof buffer, n).ptr;
  return std::string(buffer, end);
}

static std::string buildMessage(const std::string& name, double n) {
  return "Hello, " + name + "! You are number " + text(n) + " on the list.";
}

int main() {
  double acc = 0;
  for (int i = 0; i < 100000; ++i) {
    const std::string msg = buildMessage("Alberto", i);
    if (i == 0) std::printf("%s\n", msg.c_str());
    acc += i;
  }
  std::printf("%.0f\n", acc);
}
