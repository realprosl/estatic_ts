# `comptime`

Evaluación durante la compilación: el resultado queda como constante.

```ts
function cuadrado(n: number): number { return n * n; }
const a: number = comptime((): number => cuadrado(4));

@comptime
function suma(): number {
  let total: number = 0;
  for (let i: number = 0; i < 10; i++) total += i;
  return total;
}
const b: number = suma();
print(a + b);
```

- `comptime` recibe un callback sin parámetros. Una función `@comptime` se
  evalúa en cada llamada.
- Se respetan las sobrecargas y los ámbitos léxicos.
- Cada evaluación raíz tiene límites de instrucciones, recursión y tamaño de
  valores (`COMPTIME_INSTRUCTION_LIMIT`, `COMPTIME_RECURSION_LIMIT`,
  `COMPTIME_VALUE_LIMIT`).
- Los enteros de 64 bits se calculan con precisión exacta; desbordes,
  desplazamientos inválidos y conversiones con pérdida son errores.

Ejemplos: [`comptime-budgets`](../examples/comptime-budgets/main.ts),
[`comptime-overloads`](../examples/comptime-overloads/main.ts),
[`comptime-integer64`](../examples/comptime-integer64/main.ts),
[`comptime-exact64`](../examples/comptime-exact64/main.ts).
Detalle interno: [`compiler/checker/COMPTIME.md`](../compiler/checker/COMPTIME.md).
