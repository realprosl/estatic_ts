// B4: match exhaustivo sobre una unión de clases; cada rama usa su dato.
// Compara contra holds_alternative + std::get en C++.

class Ok {
  value: number;
  constructor(v: number) { this.value = v; }
}
class Err {
  code: number;
  constructor(c: number) { this.code = c; }
}
type Res = Ok | Err;

function describe(r: Res): number {
  return match(r, [
    whenType<Ok>((x: Ok): number => x.value),
    whenType<Err>((x: Err): number => 0 - x.code),
  ]);
}

let sum: number = 0;
for (let i: number = 0; i < 1000000; i = i + 1) {
  if (i % 3 == 0) sum = sum + describe(new Ok(i));
  else sum = sum + describe(new Err(i));
}
print(numberToString(sum));
