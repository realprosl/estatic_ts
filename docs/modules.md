# Módulos

```ts
import identidad, { Box as Caja } from "./index";
import * as model from "./model";
export default function f(): void {}
export { a as b } from "./otro";
export * from "./otro";
export * as espacio from "./otro";
const perezoso = await import("./ruta");   // solo rutas literales
```

- `import * as x` es un espacio de nombres estático, no un objeto: no admite
  índices calculados.
- `import()` no carga en ejecución: el grafo es estático.
- Los símbolos privados no se pueden importar; dos módulos pueden repetir
  nombres privados.
- La biblioteca estándar usa el prefijo `estatic:`.
- Alias de rutas y raíces: `estatic.config.json` (ver
  [`INSTALL.md`](../INSTALL.md)).

Ejemplos: [`module-exports`](../examples/module-exports/main.ts),
[`imports-as`](../examples/imports-as/main.ts),
[`module-private-symbols`](../examples/module-private-symbols/main.ts).
Detalle del cargador: [`compiler/modules/README.md`](../compiler/modules/README.md).
