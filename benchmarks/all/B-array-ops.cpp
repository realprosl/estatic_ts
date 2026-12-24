#include <cmath>
#include <cstdio>
#include <vector>

// Los mismos arrays intermedios que filter, map y reduce.
static double sumOfSquaresOfEvens() {
  std::vector<double> arr;
  for (int i = 0; i < 1000; ++i) arr.push_back(i);
  std::vector<double> evens;
  for (double x : arr) if (std::fmod(x, 2) == 0) evens.push_back(x);
  std::vector<double> squares;
  squares.reserve(evens.size());
  for (double x : evens) squares.push_back(x * x);
  double acc = 0;
  for (double x : squares) acc += x;
  return acc;
}

int main() {
  double total = 0;
  for (int i = 0; i < 100; ++i) total += sumOfSquaresOfEvens();
  std::printf("%.0f\n", total);
}
