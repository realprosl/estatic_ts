# `@etsgen` y `@cppgen`

`@etsgen` marca una función que, en compilación, devuelve código Estatic que se
inserta donde se llama (como sentencia). El texto se analiza y comprueba como
código normal.

```ts
@etsgen
function emite(valor: number): string {
  return `print(${valor});`;
}
emite(7);
```

- Los nombres declarados en el fragmento son privados. `@etsPublish` conserva el
  de una variable, función, clase o interfaz en el ámbito del llamante.
- `etsDefinition("nombre")` accede a un símbolo del módulo que define el
  generador.
- Para importar un nombre publicado, el módulo productor lo anuncia con
  `export { nombre }`.
- Hay límites de instrucciones, recursión, valores y texto generado
  (`ETSGEN_*_LIMIT`).

- Para depurar el código expandido de un generador, pasa `--dump-etsgen` a `etsc` (imprime cada fragmento generado con su archivo y línea de origen).

Ejemplos: [`etsgen-publication`](../examples/etsgen-publication/main.ts),
[`etsgen-limits`](../examples/etsgen-limits/main.ts),
[`etsgen-hygiene`](../examples/etsgen-hygiene/main.ts),
[`generated-module-exports`](../examples/generated-module-exports/main.ts).

`@cppgen` inserta el C++ que devuelve la función, **sin ninguna comprobación**
del dialecto. Ver [`native-include-cppgen.md`](./native-include-cppgen.md).
