#!/usr/bin/env bash
# runtime-header-bench.sh — coste de las cabeceras del runtime en una unidad (#450).
#
# Uso: scripts/runtime-header-bench.sh --compiler ETSC [--out DIR] [--budget SEGUNDOS]
#
# Construye un programa pequeño con estatic:fs y await, y mide:
#   - g++ de la unidad del programa (main.cpp) tras cambiar una línea, con la
#     cabecera precompilada del runtime (mejor de 3, segundos de CPU);
#   - una unidad vacía con esa cabecera (lo que cuesta el runtime en sí);
#   - líneas de main.cpp tras el preprocesador y tamaño de la cabecera.
# --budget hace fallar el guion si main.cpp supera esos segundos de CPU.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
compiler="" out="" budget=0
while (($#)); do
  case "$1" in
    --compiler) compiler="$2"; shift 2 ;;
    --out) out="$2"; shift 2 ;;
    --budget) budget="$2"; shift 2 ;;
    --help|-h) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "runtime-header-bench: opción desconocida: $1" >&2; exit 2 ;;
  esac
done
[ -x "$compiler" ] || { echo "runtime-header-bench: falta --compiler ETSC" >&2; exit 2; }
compiler="$(cd "$(dirname "$compiler")" && pwd)/$(basename "$compiler")"
if [ -z "$out" ]; then out="$(mktemp -d "${TMPDIR:-/tmp}/etsc-header-bench.XXXXXX")"; else rm -rf "$out"; mkdir -p "$out"; fi
out="$(cd "$out" && pwd)"
export ESTC_ROOT="$repo" XDG_CACHE_HOME="$out/cache" ESTATIC_PCH_SYNC=1
cd "$out"
printf '{"entry":"main.ts","output":{"cpp":"build/app.cpp","binary":"build/app"},"compiler":{"enabled":true}}\n' > estatic.config.json
echo "hola" > datos.txt
program() { printf 'import fs from "estatic:fs";\nasync function main(): Promise<void> {\n  const r = await fs.readFile("datos.txt");\n  if (r.isOk()) print("%s " + r.value()); else print("error");\n}\nawait main();\n' "$1" > main.ts; }
program v0; "$compiler" build --no-progress > build.log 2>&1 || { cat build.log >&2; exit 1; }
[ "$(./build/app | head -1)" = "v0 hola" ] || { echo "runtime-header-bench: salida inesperada" >&2; exit 1; }
pch="$(find "$out/cache" -name 'pch.hpp' | head -1)"
[ -n "$pch" ] || { echo "runtime-header-bench: no se creó la cabecera precompilada" >&2; exit 1; }
gch="$(ls "$pch".gch "${pch%.hpp}.hpp.pch" 2>/dev/null | head -1 || true)"
units="$out/build/app.cpp.units"
flags=(-std=c++20 -O0 -pthread -fno-exceptions "-I$repo" -DETS_RUNTIME_PRECOMPILED)
uv="$repo/build/libs/libuv/include"; [ -f "$uv/uv.h" ] && flags+=("-I$uv")
cxx="${CXX:-g++}"
cpu() { local best=999 t; for _ in 1 2 3; do /usr/bin/time -o "$out/t" -f '%U %S' "$cxx" "${flags[@]}" -include "$pch" -Winvalid-pch -c "$1" -o "$out/x.o" 2>/dev/null
  t="$(awk '{printf "%.2f", $1+$2}' "$out/t")"; best="$(awk -v a="$t" -v b="$best" 'BEGIN{print (a<b)?a:b}')"; done; echo "$best"; }
program v1; "$compiler" build --no-progress >> build.log 2>&1
echo 'int x;' > "$out/empty.cpp"
main_cpu="$(cpu "$units/main.cpp")"; empty_cpu="$(cpu "$out/empty.cpp")"
lines="$("$cxx" "${flags[@]}" -E "$units/main.cpp" | wc -l | tr -d ' ')"
size="$( [ -n "$gch" ] && awk '{printf "%.0f MB", $1/1048576}' <<<"$(wc -c < "$gch")" || echo "?")"
{ echo "main.cpp (con la cabecera del runtime): $main_cpu s de CPU"
  echo "unidad vacía (solo el runtime): $empty_cpu s de CPU"
  echo "main.cpp tras el preprocesador: $lines líneas"
  echo "cabecera precompilada del runtime: $size"; } | tee "$out/report.txt"
if [ "$budget" != 0 ] && awk -v t="$main_cpu" -v b="$budget" 'BEGIN{exit !(t > b)}'; then
  echo "runtime-header-bench: $main_cpu s supera el presupuesto de $budget s" >&2; exit 1
fi
