#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
source "$root/compiler/native/progress.sh"
ETSC_CLI_SCOPE=compiler
trace=()
if ! etsc_color || [[ ${ESTATIC_BUILD_VERBOSE:-0} == 1 ]]; then trace=(--verbose); fi
export ESTC_ROOT="$root"
export TMPDIR="${TMPDIR:-$root/build/tmp}"
output=${ESTATIC_ETS_BUILD_DIR:-build/ets-compiler}
# La huella de compiler/: identifica al compilador que se construye (la cache de
# sintaxis la usa como clave).
compiler_fingerprint() {
  (cd "$root" && find compiler -type f \( -name '*.ts' -o -name '*.hpp' -o -name '*.cpp' \) \
      -not -name '*.test.ts' | LC_ALL=C sort | while IFS= read -r f; do sha256sum "$f"; done) | sha256sum | cut -d' ' -f1
}
compiler_fingerprint="$(compiler_fingerprint)"
mkdir -p "$TMPDIR" "$output"
stage=${1:-stage1}
optimization=${ESTATIC_ETS_OPTIMIZATION:--O1}
case "$optimization" in -O1|-O2|-O3) ;; *) echo 'Expected -O1, -O2 or -O3' >&2; exit 2 ;; esac
measure() {
  local phase="$1" presenter="$2" label="$3"
  shift 3
  "$presenter" "$label" /usr/bin/time -a -o "$output/timings.tsv" -f "$phase\t%e\t%U\t%S\t%M" "$@"
}
printf 'phase\twall_seconds\tuser_seconds\tsystem_seconds\tpeak_rss_kib\n' > "$output/timings.tsv"
if [[ "$stage" != stage1 && "$stage" != stage2 ]]; then
  echo 'Usage: scripts/build-ets-compiler.sh [stage1|stage2]' >&2
  exit 2
fi
if [[ ! -x native-cpp/native/etsc || native-cpp/compiler/unity.cpp -nt native-cpp/native/etsc ]]; then
  measure seed-build etsc_step "Semilla · construir compilador C++" bash native-cpp/build-all.sh
fi
# The seed is a complete ETS compiler (native-cpp/compiler/unity.cpp). Analysis
# and C++ compilation run as separate steps so they are never in memory together.
# ESTATIC_CI_CACHE: caché entre ejecuciones de la CI, solo para la generación 1 (la
# hace la semilla, cuya identidad no cambia en cada PR). La 2 se hace siempre en frío.
cache=(); if [[ -n ${ESTATIC_CI_CACHE:-} ]]; then mkdir -p "$ESTATIC_CI_CACHE"; cache=(--cache "$ESTATIC_CI_CACHE"); fi
ETSC_LOG_FILE="$output/stage1-analysis.log" measure seed-analysis etsc_spin "Generación 1 · analizar fuentes ETS" native-cpp/native/etsc compiler/driver/main.ts --check \
  --emit-ir "$output/stage1.ir.json" ${cache[@]+"${cache[@]}"} "${trace[@]}"
measure stage1-build etsc_step "Generación 1 · construir ejecutable" native-cpp/native/etsc --from-ir "$output/stage1.ir.json" --build \
  -o "$output/stage1.cpp" --binary "$output/etsc" --cxx-flag "$optimization"  ${cache[@]+"${cache[@]}"} \
  --cxx-flag "-DESTATIC_FRONTEND_ID=\"$compiler_fingerprint\"" "${trace[@]}"
if [[ "$stage" == stage2 ]]; then
  # This generation performs analysis, lowering, emission and orchestration in ETS.
  ETSC_LOG_FILE="$output/stage2-analysis.log" measure stage2-analysis etsc_spin "Generación 2 · analizar con el compilador ETS" "$output/etsc" compiler/driver/main.ts --check \
    --emit-ir "$output/stage2.ir.json" \
    "${trace[@]}"
  measure stage2-build etsc_step "Generación 2 · construir ejecutable" "$output/etsc" --from-ir "$output/stage2.ir.json" --build \
    -o "$output/stage2.cpp" --binary "$output/etsc-stage2" --cxx-flag "$optimization" \
    --cxx-flag "-DESTATIC_FRONTEND_ID=\"$compiler_fingerprint\"" "${trace[@]}"
fi
