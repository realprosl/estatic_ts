# Compilador de Estatic

El compilador está escrito en el propio dialecto y se construye a sí mismo desde
la semilla C++ de [`native-cpp/`](../native-cpp/README.md). El recorrido es:
lexer → parser → módulos → expansión `@etsgen`/`@derive` → binder → checker
(tipos, seguridad, efectos y `comptime`) → IR (`ets-ir-2`) → C++20 o WebAssembly 1.0 (`--target wasm`).

## Capas

Cada capa solo importa de sí misma o de las que tiene debajo, sin ciclos. Lo
comprueba `audit/layers.ts` (`npm run audit:layers`, también dentro de `npm test`).

| Capa | Directorios | Puede importar de |
|---|---|---|
| `platform` | `platform/` (cabecera nativa en `modules/platform.hpp`) | — |
| `syntax` | `lexer/`, `parser/` | platform |
| `diag` | `diag/` | syntax, platform |
| `semantic` | `modules/`, `binder/`, `checker/`, `analysis/` | diag, syntax, platform |
| `ir` | `ir/` | semantic y las de debajo |
| `backend-cpp` | `backend/` | de `ir/` solo `ir/model.ts`; platform |
| `wasm` | `wasm/` | de `ir/` solo `ir/model.ts`; platform |
| `driver` | `driver/`, `audit/` y las entradas `*/demo.ts` | todas |

`ast/`, `parser/`, `checker/`, `ir/` y `backend/` son submódulos git con su
propio repositorio y documentación.

## Documentos

- [Driver `etsc`](./CLI.md) y [compilación autoalojada](./driver/README.md)
- [Contrato de diagnósticos](./diag/DIAGNOSTICS.md)
- [Parser](./parser/README.md), [checker](./checker/README.md),
  [IR](./ir/README.md), [backend](./backend/README.md)

## Pruebas por capa

```bash
npm run test:bootstrap:lexer
npm run test:bootstrap:parser
npm run test:bootstrap:frontend
npm run test:bootstrap:modules
npm run test:bootstrap:binder
npm run test:bootstrap:checker
npm run test:bootstrap:ir
npm run test:bootstrap:ir:cpp
npm run test:wasm
```
