# Proyectos multi-módulo

| Proyecto | Qué ejercita | `etsc --check main.ts` |
|---|---|---|
| `comptime_lib/` | Librería `@comptime` que usa `app_basic` (no tiene `main.ts`) | — |
| `app_basic/` | `@comptime` entre módulos y `comptime()` | pasa |
| `app_generated/` | `@cppgen` y `@etsgen` en módulos separados | pasa |
| `app_collections/` | Strings y arrays entre módulos | falla: usa `length()` global, que ya no existe |
| `app_string_ops/` | Builtins de string | falla: usa `charAt`, `indexOf` y `substring` globales, que ya no existen |

`run.sh` es anterior a la versión actual (apunta a una ruta local de `etsc` y
enlaza el runtime a mano) y no pasa. La CI no ejecuta esta carpeta.
