// Map y Set con muchas altas y bajas (#460): el índice crece, libera huecos y
// compacta sin perder claves ni el orden de inserción. La salida es la de Node.

let m: Map<string, number> = new Map<string, number>();
for (let i: number = 0; i < 5000; i = i + 1) { m.set("k" + numberToString(i), i); }
for (let i: number = 0; i < 5000; i = i + 2) { m.delete("k" + numberToString(i)); }
for (let i: number = 0; i < 5000; i = i + 3) { m.set("k" + numberToString(i), i * 10); }

let found: number = 0;
let sum: number = 0;
for (let i: number = 0; i < 5000; i = i + 1) {
  const key: string = "k" + numberToString(i);
  if (m.has(key)) { found = found + 1; sum = sum + (m.get(key) ?? 0); }
}
print(numberToString(m.size) + " " + numberToString(found) + " " + numberToString(sum));

// El orden de recorrido pesa cada valor por su posición.
let position: number = 0;
let order: number = 0;
for (const [key, value] of m) { position = position + 1; order = (order + position * value) % 1000003; }
print(numberToString(position) + " " + numberToString(order));

// Ventana deslizante: siempre quedan las 4 últimas claves.
let window: Set<number> = new Set<number>();
for (let i: number = 0; i < 3000; i = i + 1) {
  window.add(i * 4096);
  if (i >= 4) { window.delete((i - 4) * 4096); }
}
for (const value of window) { print(numberToString(value)); }
print(numberToString(window.size) + " " + (window.has(0) ? "si" : "no"));

// Vaciar del todo y volver a usar.
for (let i: number = 0; i < 5000; i = i + 1) { m.delete("k" + numberToString(i)); }
print(numberToString(m.size));
m.set("b", 2).set("a", 1).set("b", 3);
for (const [key, value] of m) { print(key + "=" + numberToString(value)); }
m.clear();
m.set("z", 26);
print(numberToString(m.size) + " " + numberToString(m.get("z") ?? 0));
