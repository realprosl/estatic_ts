// B5: coste de llamar a los callbacks de un match con ramas triviales, frente a
// una función con un if en C++.

function trivial(n: number): number {
  return match(n, [
    when(0, (v: number): number => v + 1),
    otherwise((v: number): number => v),
  ]);
}

let sum: number = 0;
for (let i: number = 0; i < 5000000; i = i + 1) {
  sum = sum + trivial(i);
}
print(numberToString(sum));
