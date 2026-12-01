# Caché de análisis por módulo (#344)

Con `--cache DIR` (o en un proyecto con `estatic.config`: `incremental.cacheDirectory`,
que por defecto es `build/.estatic/cache`; `incremental.enabled: false` la quita), `etsc`
reutiliza entre ejecuciones el análisis de flujos por función de cada módulo,
que es la fase más cara de la seguridad de memoria.

## Qué se guarda

Hay una entrada por módulo en `DIR/flows/`. Cada entrada contiene:

- los diagnósticos que produjo el análisis de las funciones del módulo, con su
  posición (nodo) y el módulo en que aparecen;
- los módulos cuyo cuerpo se reanalizó con precisión al seguir llamadas
  (dependencias de cuerpo).

## Cuándo se reutiliza

La entrada vale si coinciden:

1. la clave semántica del módulo: identidad del compilador, contenido del
   módulo, interfaces (firmas, tipos y contratos de efectos) de lo que importa
   y cuerpos de los que exige el checker (genéricos y `comptime`);
2. las opciones de análisis;
3. el contenido y la interfaz de cada módulo cuyo cuerpo se reanalizó.

Si se cambia el cuerpo de una función sin tocar su interfaz, solo se vuelven a
analizar ese módulo y los que reprodujeron ese cuerpo. Los diagnósticos se
publican en el mismo orden que en un análisis completo.

La caché no se usa si el proyecto ya tiene errores antes de los flujos.

## Límites actuales

- Los flujos de las variables globales, el binder, los tipos, los efectos, el
  lowering y la verificación de la IR se recalculan enteros en cada análisis. Son
  rápidos porque el AST, las tablas del binder y del checker y la IR se comparten
  (`rc`) entre fases en vez de copiarse: analizar `compiler/` ocupa unos 0,7 GB
  (antes, más de 5).
- El resumen de efectos cubre las llamadas con parámetros por valor sin propiedad,
  los `constRef<T>` de un `T` sin propiedad ni préstamos (si la función no escribe en
  la raíz del argumento ni lo guarda) y los constructores. Las demás se reanalizan con
  precisión y crean una dependencia de cuerpo: callbacks, movimientos, `ref<T>`,
  genéricos sobre tipos con propiedad y defaults con efectos.
  `ESTATIC_FLOW_CONTRACTS_TRACE=1` escribe la causa de cada una.
  `ESTATIC_FLOW_CONTRACTS=1` resume las llamadas entre módulos y `=2` resume
  todas. Son modos experimentales para medir qué falta en el contrato.

## Copiar antes de modificar

Los nodos del AST son `rc<AstNode>` y los comparten las copias del grafo. Quien
los cambia después del parser (tipos derivados, operadores, `@etsgen`) llama antes
a `ownModule` u `ownNode` (`compiler/modules/loader.ts`), que sustituye el nodo por
una copia propia. La demo del checker comprueba que el AST y el binder no cambian.

## Iterar sobre el compilador

`native-cpp/build-compiler.sh --seed DIR --out BINARIO --force --one-step`, con un
compilador reciente en `DIR/etsc` y `ESTATIC_COMPILER_JOBS=4`, analiza y construye
`compiler/` en un proceso. Tras cambiar el cuerpo de una función de un módulo hoja
recompila solo su unidad C++; el IR se escribe en la caché en segundo plano.

## Comprobar la caché

- `ESTATIC_VERIFY_CACHE=1` repite el análisis sin ninguna caché y falla si los
  diagnósticos o la IR no son los mismos.
- `scripts/incremental-compiler.sh --compiler ETSC` mide la recompilación de
  `compiler/` tras un cambio de cuerpo y verifica el resultado con un cambio de
  cuerpo, uno de interfaz y uno con error. La CI completa lo ejecuta (trabajo
  `selfhost-O2`) y publica los tiempos como anotaciones.

## IR completo sin cambios

Si ningún módulo cargado ha cambiado (mismo contenido, opciones y compilador),
`etsc` no analiza: reutiliza el IR verificado de la ejecución anterior para ese
punto de entrada (`DIR/ir/`). El análisis es determinista, así que el IR es
idéntico byte a byte. Solo se guarda un IR por entrada y solo si no hubo
diagnósticos.

`ESTATIC_NO_ANALYSIS_CACHE=1` desactiva la caché de flujos y la de IR (la de
sintaxis sigue activa). La usa `scripts/benchmark-analysis.py` para medir el
análisis semántico completo.
