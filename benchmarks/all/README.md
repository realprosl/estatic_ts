# Benchmarks: Estatic frente a C++ escrito a mano

Cada par `B-*.ts` / `B-*.cpp` implementa el mismo patrón (aritmética, arrays,
clases, closures, `for..of`, genéricos, `Optional`, `ptr`/`move`, recursión y
strings).

```bash
cd benchmarks/all
bash run-benchmarks.sh   # requiere hyperfine; genera RESULTS.md
```

El binario de Estatic enlaza además el runtime, así que parte de la diferencia
en los programas pequeños es su arranque. No se guardan resultados en el
repositorio: mide en tu máquina.
