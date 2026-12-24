#include <cstdio>
#include <utility>
#include <vector>

// Por valor, como en el dialecto; quien llama ya no usa el array y lo mueve.
static double sumArray(std::vector<double> arr) {
  double s = 0;
  for (double x : arr) s += x;
  return s;
}

int main() {
  double total = 0;
  for (int i = 0; i < 1000; ++i) {
    std::vector<double> arr;
    for (int j = 0; j < 10000; ++j) arr.push_back(j);
    total += sumArray(std::move(arr));
  }
  std::printf("%.0f\n", total);
}
