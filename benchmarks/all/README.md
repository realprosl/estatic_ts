# Benchmarks: Estatic frente a C++ escrito a mano

Cada par `B-*.ts` / `B-*.cpp` implementa el mismo patrón (aritmética, arrays,
clases, closures, `for..of`, genéricos, `Optional`, `ptr`/`move`, recursión y
strings) y debe imprimir lo mismo.

```bash
ETSC=etsc benchmarks/all/run-benchmarks.sh              # todos; escribe RESULTS.md
benchmarks/all/run-benchmarks.sh B-closures --runs 30   # uno solo
```

Hacen falta Python 3 y `g++`. El ratio descuenta el arranque de cada binario (el
de Estatic inicializa el runtime). Los programas que duran menos que el ruido,
como `B-recursive`, no llevan ratio. `RESULTS.md` no se guarda en el repositorio:
mide en tu máquina.
