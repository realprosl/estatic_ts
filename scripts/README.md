# `scripts/`

Se ejecutan desde la raíz del repositorio.

| Script | Qué hace |
|---|---|
| `build-runtime-deps.sh` | Descarga y compila las dependencias nativas en las versiones de `runtime-deps.versions` |
| `build-runtime.sh` | Precompila el runtime a `.o` |
| `build-libuv.sh`, `build-boringssl.sh`, `build-curl.sh` | Compilan cada librería desde `third_party/` |
| `build-tree-sitter.sh`, `regenerate-tree-sitter.sh` | Gramática Tree-sitter |
| `build-ast-dump.sh` | Herramienta para inspeccionar el AST |
| `postinstall.sh` | Se ejecuta tras `npm install` |
| `build-ets-compiler.sh`, `check-ets-compiler.sh` | Construyen y prueban el compilador autoalojado |
| `selfhost-ir-frontend.sh` | Adaptador de CI: fuente → IR en JSON |
| `generate-estatic-modules-dts.ts` | Genera `types/estatic-modules.d.ts` |
| `check-docs-sync.ts` | Comprueba `LIMITATIONS.md` contra el código |
| `check-memory.sh` | Pruebas de memoria del runtime con sanitizers |
| `check-http-limits.sh`, `check-http-routing.sh`, `check-http-ws.sh` | Regresiones HTTP y WebSocket |
| `ci-tests.mjs`, `ci-annotate.mjs` | Selección de pruebas y anotaciones de CI |
| `compiler-build-bench.sh`, `incremental-compiler.sh`, `runtime-header-bench.sh`, `benchmark-analysis.py` | Mediciones de tiempos de compilación |
| `build-demo-page.ts` | Genera `docs/demos.html` (`npm run demos`) |
