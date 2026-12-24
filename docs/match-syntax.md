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

Por la etiqueta de una unión de objetos, `match(r, "kind", [...])`; el callback
recibe la alternativa que corresponde y `otherwise`, las que quedan:

```ts
type Resultado = { kind: "ok"; valor: number } | { kind: "error"; mensaje: string };
function texto(r: Resultado): string {
  return match(r, "kind", [
    when("ok", (o: { kind: "ok"; valor: number }): string => "valor " + o.valor),
    when("error", (e: { kind: "error"; mensaje: string }): string => e.mensaje),
  ]);
}
print(texto({ kind: "ok", valor: 3 }));
```

`if`, `switch`, `&&` y `? :` estrechan igual; ver
[uniones discriminadas](TUTORIAL.md#uniones-discriminadas).
