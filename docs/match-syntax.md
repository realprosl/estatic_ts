# `match`

`match` es una función intrínseca con sintaxis de TypeScript válida. Devuelve el
valor del primer caso que coincide. No necesita import.

```ts
function nombre(n: number): string {
  return match(n, [
    when(0, (v: number): string => "cero"),
    otherwise((): string => "otro"),
  ]);
}
print(nombre(0));
```

Por tipo, sobre una unión de tipos; el callback recibe el valor ya estrechado:

```ts
function describe(v: string | number): string {
  return match(v, [
    whenType<string>((s: string): string => "texto " + s),
    whenType<number>((n: number): string => "número"),
  ]);
}
print(describe("a"));
```

| Caso | Coincide cuando |
|---|---|
| `when(valor, callback)` | el sujeto es igual (`==`) a `valor` |
| `whenType<T>(callback)` | el sujeto de la unión contiene un `T` |
| `otherwise(callback)` | ninguno anterior ha coincidido |

- Los parámetros de los callbacks llevan tipo.
- No hay comprobación de exhaustividad: si ningún caso coincide y falta
  `otherwise`, el programa aborta.
- No hay rangos, guardas ni patrones de desestructuración.

La forma con discriminador, `match(r, "kind", [...])`, falla hoy con
`IR_UNSUPPORTED` sobre uniones de tipos objeto; ver
[`LIMITATIONS.md`](../LIMITATIONS.md).
