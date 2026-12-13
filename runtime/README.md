# `runtime/` — runtime C++

Es el único runtime C++ del repositorio: lo usan la semilla (`native-cpp/`), el
compilador, la instalación y los programas generados. Compila con
`-std=c++20 -pthread -fno-exceptions`, en Linux y macOS.

| Ruta | Contenido |
|---|---|
| `ets_*.hpp` / `ets_*.cpp` | Declaraciones e implementación; los `.cpp` se precompilan al instalar |
| `lib/` | Librerías `estatic:*` escritas en el dialecto, con sus cabeceras |
| `prelude/` | Código disponible sin `import` |
| `bindings/` | Bindings a librerías C (`zlib`, `dynlib`) |
| `ast/` | Cabeceras del AST |
| `external/` | Código de terceros |
| `libuv/tests/` | Pruebas del event loop (libuv es el único backend) |

El generador incluye las cabeceras que usa cada unidad y el driver enlaza solo
las librerías necesarias.

## Añadir una función

1. Impleméntala en C++ (`namespace ets` o el espacio del módulo), con la
   declaración en `.hpp` y, si no es trivial, la definición en `.cpp`.
2. Expónla en `runtime/lib/<módulo>.ts`; no hay que tocar `compiler/`:

   ```ts
   @include("runtime/lib/fs.hpp")
   @cpp_native("ets_fs_lib::exists") export function existsSync(path: string): boolean;
   ```

3. Regenera las declaraciones del editor: `npm run generate:estatic-dts`.
4. Añade una prueba en `compiler/ir/cpp.test.ts` o en `test/e2e/`.
