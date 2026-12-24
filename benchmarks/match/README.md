# Benchmarks: `match` frente a C++ escrito a mano

Cinco pares `.ts` / `.cpp`: match por valor, por discriminador (`string`),
`whenType` sobre una unión, match exhaustivo sobre una unión de clases y el coste
de llamar a los callbacks.

```bash
ETSC=etsc benchmarks/match/run-benchmarks.sh   # escribe RESULTS.md
```

Mismas opciones y requisitos que [`../all`](../all/README.md).
