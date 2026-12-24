// B-closures: closure que captura un array por referencia y se llama en un bucle.
// Mide el coste de llamar a la closure, frente a un lambda de C++.

let acc: number = 0;
for (let i: number = 0; i < 1000; i = i + 1) {
  let counts: number[] = [];
  for (let k: number = 0; k < 100; k = k + 1) {
    counts.push(0);
  }
  // Capturamos `counts` por referencia
  const increment: (idx: number) => void = (idx: number): void => {
    counts[idx] = counts[idx] + 1;
  };
  for (let j: number = 0; j < 1000; j = j + 1) {
    increment(j % 100);
  }
  for (let k: number = 0; k < 100; k = k + 1) {
    acc = acc + counts[k];
  }
}

print(numberToString(acc));
