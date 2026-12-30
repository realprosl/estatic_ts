# Benchmark del motor regex 100 % en Estatic (`estatic:regexp`)

Compara el motor propio escrito en Estatic (sin `std::regex` ni excepciones C++) en sus tres modos:
- **`RegExp` (runtime)**: camino rápido literal, intérprete lineal determinista, NFA bit-parallel en `u64`, PikeVM lineal y VM de backtracking iterativa.
- **`@comptime` (`compileRegex` + `staticRegex`)**: bytecode precompilado como constante en tiempo de compilación.
- **`@etsgen` (`defineRegex`)**: código AOT especializado generado al compilar (bucles desenrollados o NFA bit-parallel en registros `u64` + clases resultado con grupos con nombre tipados).

Frente a **C++ `std::regex` (`g++ -std=c++20 -O2`)** y **Node.js v22 (V8 Irregexp)**.

## Cómo ejecutar

```bash
python3 benchmarks/regexp/run.py
```

## Resultados (mejor de 3, `etsc --release --auto-ref`)

| Benchmark | C++ `std::regex` (`-O2`) | Node.js v22 (V8) | Estatic `RegExp` | Estatic `@comptime` | Estatic `@etsgen` AOT | Speedup vs `std::regex` |
|---|---:|---:|---:|---:|---:|---:|
| Email 100k (`^[^@\s]+@[^@\s]+\.\w+$`) | 106.86 ms | 16.91 ms | 136.17 ms | 136.90 ms | **25.49 ms** | **4.2×** |
| Fechas 25k (`(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})`) | 33.33 ms | 11.75 ms | 14.77 ms | — | **12.84 ms** | **2.6×** |
| Prefijo + captura (`function\s+(\w+)`) | 87.05 ms | 1.58 ms | 2.72 ms | — | **2.54 ms** | **34.3×** |
| Replace literal (`/error/g` → `WARN`) | 66.48 ms | 7.18 ms | **6.49 ms** | — | — | **10.2×** |
| ReDoS `/(a+)+b/` sobre `a`×22 + `c` | 520.35 ms | 579.77 ms | **0.01 ms** | — | — | **52 035×** |

Extra ReDoS (`a`×100 + `c`, imposible en `std::regex` y V8): Estatic = **0.02 ms**.
