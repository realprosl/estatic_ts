# Benchmarks: `match` frente a C++ escrito a mano

Cinco pares `.ts` / `.cpp`: match por valor, por discriminador, `whenType` sobre
una unión, match exhaustivo y el coste de la función inmediata generada.

```bash
cd benchmarks/match
bash run-benchmarks.sh   # requiere hyperfine; genera RESULTS.md
```

No se guardan resultados en el repositorio: mide en tu máquina. El match por
discriminador sobre tipos objeto falla hoy (ver
[`LIMITATIONS.md`](../../LIMITATIONS.md)).
