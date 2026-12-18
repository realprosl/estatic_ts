# Repositorios del compilador

El compilador se reparte en varios repositorios que `estatic_ts` monta como submódulos **en la misma ruta**,
de modo que los imports (`../parser/index`, ...) no cambian. Se respeta la auditoría de capas
(`compiler/audit/layers.ts`).

| Ruta | Repositorio | Capa |
|---|---|---|
| `compiler/ast` | [estatic-ast](https://github.com/realprosl/estatic-ast) | vocabulario del AST (nodos, aristas, atributos) |
| `compiler/parser` | [estatic-parser](https://github.com/realprosl/estatic-parser) | parser y listeners |
| `compiler/checker` | [estatic-cheker](https://github.com/realprosl/estatic-cheker) | comprobador semántico |
| `compiler/ir` | [estatic-ir](https://github.com/realprosl/estatic-ir) | modelo del IR y lowering |
| `compiler/backend` | [backend-cpp](https://github.com/realprosl/backend-cpp) | generador de C++ |

Se quedan en `estatic_ts`: `lexer`, `diag`, `binder`, `modules`, `analysis`, `platform`, `driver`, `build`,
`audit`, `runtime/`, `native-cpp/` (semilla) y la documentación.

## Trabajar con ellos

```sh
git clone --recurse-submodules https://github.com/realprosl/estatic_ts.git
git submodule update --init --recursive      # si ya clonaste sin --recurse-submodules
```

Para cambiar un submódulo: haz el commit dentro de `compiler/<dir>`, súbelo a su repo y, en `estatic_ts`,
commitea el nuevo puntero (`git add compiler/<dir>`). Los repos no se pueden construir solos: dependen de
las capas inferiores que viven en `estatic_ts`, así que se desarrollan dentro de su checkout.

### Punteros alineados

Cada repo añade un commit de versión después de fusionar su PR, así que el puntero de `estatic_ts`
quedaría siempre uno por detrás. Al publicar cada versión, `auto-version.yml` ejecuta
`scripts/align-submodules.sh`, que avanza los punteros si solo cambian `package.json` o documentación.
Los cambios de código nunca se avanzan solos: necesitan una PR en `estatic_ts` con su CI.

```sh
scripts/align-submodules.sh --check   # ¿están todos en el main de su repo?
```

## Cambiar de backend

El contrato entre el frontend y el backend es el IR (`compiler/ir/model.ts`). Un backend nuevo
solo lee el IR; hoy `runtime/` y los bindings siguen en `estatic_ts` porque `backend-cpp` los usa.
