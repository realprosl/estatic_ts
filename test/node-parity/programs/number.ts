console.log(0.1 + 0.2, 1 / 3, 100, 1e21, 1e-7, 123456789012345680000);
console.log(-0, 0 / 1, 5 % 3, -5 % 3, 2 ** 10, 7 / 2);
console.log(1 / 0, -1 / 0); const nan: number = 0 / 0; console.log(nan, nan == nan);
console.log(5 & 3, 5 | 3, 5 ^ 3, ~5, 1 << 4, -16 >> 2, -1 >>> 28);
console.log(0xff, 0b101, 1_000_000); let i: number = 5; console.log(i++, ++i, i--, --i);
console.log(9007199254740991, 1.0, 1.50, 1e3); console.log(String(12.5) + "x");
