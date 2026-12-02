#!/usr/bin/env bash
# incremental-compiler.sh — mide y verifica la recompilación incremental de
# compiler/ (#344).
#
# Uso: scripts/incremental-compiler.sh --compiler ETSC [--out DIR] [--jobs N]
#                                      [--opt -O1] [--budget SEGUNDOS] [--no-verify]
#
#   1. construye compiler/ en frío, con una caché vacía;
#   2. cambia el cuerpo de una función de compiler/checker/constant.ts y mide
#      el análisis, la construcción completa y qué unidades C++ se recompilan;
#   3. comprueba que el IR es idéntico al de un análisis sin cachés
#      (ESTATIC_NO_ANALYSIS_CACHE=1), tanto con ese cambio de cuerpo como con un
#      cambio de interfaz y con uno que no compila (mismos diagnósticos).
#
# Los fuentes se restauran al terminar. --budget hace fallar el guion si la
# construcción tras el cambio de cuerpo supera esos segundos; --no-verify solo mide.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
compiler="" out="" jobs=4 opt=-O1 budget=0 verify=1
while (($#)); do
  case "$1" in
    --compiler) compiler="$2"; shift 2 ;;
    --out) out="$2"; shift 2 ;;
    --jobs) jobs="$2"; shift 2 ;;
    --opt) opt="$2"; shift 2 ;;
    --budget) budget="$2"; shift 2 ;;
    --no-verify) verify=0; shift ;;
    --help|-h) sed -n '2,19p' "$0"; exit 0 ;;
    *) echo "incremental-compiler: opción desconocida: $1" >&2; exit 2 ;;
  esac
done
[ -x "$compiler" ] || { echo "incremental-compiler: falta --compiler ETSC" >&2; exit 2; }
if [ -z "$out" ]; then out="$(mktemp -d "${TMPDIR:-/tmp}/etsc-incremental.XXXXXX")"; else mkdir -p "$out"; fi
compiler="$(cd "$(dirname "$compiler")" && pwd)/$(basename "$compiler")"
out="$(cd "$out" && pwd)"; cache="$out/cache"; rm -rf "$cache"; mkdir -p "$cache"
# Los tiempos por fase (si el entorno los pide) harían distintas las salidas.
unset ESTATIC_PROFILE_ANALYSIS
export ESTC_ROOT="$repo" XDG_CACHE_HOME="$out/user-cache"
entry="$repo/compiler/driver/main.ts"
body="$repo/compiler/checker/constant.ts" interface="$repo/compiler/driver/jsonedit.ts"
cp "$body" "$out/constant.ts.orig"; cp "$interface" "$out/jsonedit.ts.orig"
restore() { cp "$out/constant.ts.orig" "$body"; cp "$out/jsonedit.ts.orig" "$interface"; }
trap restore EXIT

seconds() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.1f", b-a}'; }
report() { echo "$1" | tee -a "$out/report.txt"; }
replace() { python3 - "$@" <<'PY'
import sys
path, old, new = sys.argv[1:]
text = open(path).read()
if text.count(old) != 1: sys.exit("incremental-compiler: no encuentro el punto de cambio en " + path)
open(path, "w").write(text.replace(old, new))
PY
}
build() {
  local label="$1" start; start="$(date +%s.%N)"
  if ! /usr/bin/time -f '%M' -o "$out/$label.rss" "$compiler" "$entry" --build -o "$out/build/etsc.cpp" --binary "$out/build/etsc" --cache "$cache" \
      --jobs "$jobs" --profile-analysis --no-progress --cxx-flag "$opt" --cxx-flag "-I$repo" >"$out/$label.log" 2>&1; then tail -n 20 "$out/$label.log" >&2; return 1; fi
  built="$(seconds "$start" "$(date +%s.%N)")"
  report "$label: $built s de construcción completa, RSS máx. $(awk 'END{printf "%.0f MB", $1/1024}' "$out/$label.rss")"
}
# check ETIQUETA CACHÉ(1|0): análisis hasta el IR; guarda estado, diagnósticos e IR.
check() {
  local label="$1" start status=0 off=""; [ "$2" = 1 ] || off=1
  start="$(date +%s.%N)"
  env ${off:+ESTATIC_NO_ANALYSIS_CACHE=1} "$compiler" "$entry" --check --emit-ir "$out/$label.json" --cache "$cache" --jobs "$jobs" \
    --no-progress >"$out/$label.out" 2>&1 || status=$?
  echo "$status" >"$out/$label.status"
  report "$label: $(seconds "$start" "$(date +%s.%N)") s de análisis (salida $status)"
}
same() {
  cmp "$out/$1.status" "$out/$2.status"; cmp "$out/$1.out" "$out/$2.out"
  if [ "$(cat "$out/$1.status")" = 0 ]; then cmp "$out/$1.json" "$out/$2.json"; report "$1: IR idéntico al del análisis sin cachés"
  else report "$1: mismos diagnósticos que el análisis sin cachés"; fi
  rm -f "$out/$1.json" "$out/$2.json"
}

mkdir -p "$out/build"; : >"$out/report.txt"
build frio
find "$cache" -name '*.o' | sort >"$out/objects.before"
replace "$body" 'v.text = message; return v; }' 'const local = message; v.text = local; return v; }'
build cuerpo; body_seconds="$built"
find "$cache" -name '*.o' | sort >"$out/objects.after"
report "cuerpo: $(comm -13 "$out/objects.before" "$out/objects.after" | wc -l | tr -d ' ') objetos C++ recompilados"
if [ "$verify" = 1 ]; then
check cuerpo 1; check cuerpo-limpio 0; same cuerpo cuerpo-limpio
# ESTATIC_VERIFY_CACHE=1 hace la misma comprobación dentro de etsc.
ESTATIC_VERIFY_CACHE=1 check verificado 1; [ "$(cat "$out/verificado.status")" = 0 ] || { cat "$out/verificado.out" >&2; exit 1; }
# Interfaz: una función exportada más.
restore; replace "$interface" 'export function skipBlank(' $'export function incrementalProbe(): number { return 1; }\nexport function skipBlank('
check interfaz 1; check interfaz-limpio 0; same interfaz interfaz-limpio
# Un error de tipos en un cuerpo: los diagnósticos no dependen de la caché.
restore; replace "$body" 'v.text = message; return v; }' 'const local: number = message; v.text = message; return v; }'
check error 1; check error-limpio 0; same error error-limpio
fi
if [ "$budget" != 0 ] && awk -v t="$body_seconds" -v b="$budget" 'BEGIN{exit !(t > b)}'; then
  echo "incremental-compiler: $body_seconds s supera el presupuesto de $budget s" >&2; exit 1
fi
