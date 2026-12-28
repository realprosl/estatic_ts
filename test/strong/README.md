# Proyectos multi-módulo

| Proyecto | Qué ejercita | `etsc --check main.ts` |
|---|---|---|
| `comptime_lib/` | Librería `@comptime` que usa `app_basic` (no tiene `main.ts`) | — |
| `app_basic/` | `@comptime` entre módulos y `comptime()` | pasa |
| `app_generated/` | `@cppgen` y `@etsgen` en módulos separados | pasa |
| `app_collections/` | Strings y arrays entre módulos | pasa |
| `app_string_ops/` | Métodos de string y arrays | pasa |

Ejecución:

```bash
ETSC=build/etsc bash test/strong/run.sh
```
