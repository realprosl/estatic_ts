# Comparativa con C++, Rust, Go y Node

Microbenchmarks equivalentes en Estatic (`*.ts`, compilados con `etsc build --release`) y en `cpp/`, `go/`,
`rust/` y `node/`. `run-1.py` (fib, sieve, collatz, mandel) y `run-2.py` (hashmap, sort, objects, pipeline,
matmul, strcat) miden el mejor de 3 ejecuciones. Compiladores: g++ -O2, go build, rustc -O, node 22.

Resultados (2 núcleos, mejor de 3, segundos):

| Prueba | Estatic | C++ | Rust | Go | Node |
|---|---|---|---|---|---|
| fib(40) | 0,18 | 0,16 | 0,34 | 0,49 | 0,87 |
| sieve 20M | 0,25 | 0,14 | 0,13 | 0,22 | 0,92 |
| collatz 3M | 0,71 | 0,68 | 0,55 | 0,80 | 4,74 |
| mandelbrot 1200² | 0,21 | 0,21 | 0,20 | 0,21 | 0,24 |
| matmul 400² | 0,134 | 0,037 | 0,032 | 0,058 | 0,139 |
| pipeline 2M×20 | 0,220 | 0,118 | 0,086 | 0,713 | 1,173 |
| sort 3M | 0,402 | 0,255 | 0,110 | 0,566 | 0,945 |
| hashmap 1M | 1,153 | 0,890 | 0,730 | 0,823 | 0,995 |
| objetos 3M | 0,200 | 0,172 | 0,172 | 0,315 | 0,570 |
| strcat 2M (`s += "ab"`) | 0,04 (antes >100) | 0,019 | 0,005 | — | 0,126 |

Notas: sin `--release` el binario se compila con `-O0`. `number` es un `double`; para enteros hay que usar `i64`.

Tras #459 (`sort` con comparador: merge sort estable y sin comportamiento indefinido en `runtime/ets_collections.hpp`), en una máquina de 2 núcleos con carga, mediana de 21 de tiempo de CPU del programa `sort 3M`: C++ 0,349 s · Estatic antes 0,362 s (ya con #458; con `std::function`, como cuando se midió la tabla, 1,6×) · Estatic 0,391 s (1,12× C++). Medida solo la ordenación: 1,07–1,25× `std::sort` con datos aleatorios; con muchos repetidos, orden inverso o strings cuesta hasta 1,4–1,7× el `std::sort` anterior (precio de la estabilidad).

Tras #458 (callbacks en línea sin `std::function`), en otra máquina de 2 núcleos, mediana de 15: pipeline 2M×20 Estatic 0,10 s (antes 0,26) · C++ 0,10 s.
