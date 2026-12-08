// numberToString de enteros (vía rápida, #460) y los valores de su frontera:
// la salida es la de String(n) en JavaScript.

const values: number[] = [
  0, 1, -1, 9, 10, -10, 999999, 1000000, 2147483647, -2147483648,
  9007199254740991, -9007199254740991, 9007199254740992, -9007199254740992,
  9007199254740994, 18014398509481984, 1e20, 1e21, -1e21, 123456789e12,
  0.5, -2.25, 1234567.5, 4503599627370495.5, 1e-7, 0.1 + 0.2,
];
for (const value of values) { print(numberToString(value) + " " + ("k" + value)); }
