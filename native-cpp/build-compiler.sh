#!/usr/bin/env bash
# Construye el compilador de compiler/ (generación 2): la semilla (un etsc
# completo) analiza compiler/driver/main.ts y compila el C++ resultante. Es el ÚNICO sitio que
# lo construye; lo usan install.sh y el CI.
#
# Uso: native-cpp/build-compiler.sh --seed DIR --out BINARIO
#                                   [--force] [--static] [--update-prebuilt]
#                                   [--prebuilt-only] [--one-step]
#
#   --seed DIR         semilla ya construida (DIR/etsc)
#   --out BINARIO      dónde dejar el compilador
#   --force            ignora el compilador precompilado y lo compila
#   --static           enlace autocontenido (Linux estático; macOS solo con
#                      librerías del sistema)
#   --update-prebuilt  compila con --static y -O2 y guarda el resultado y su
#                      huella en native-cpp/prebuilt/<plataforma>/compiler/
#   --prebuilt-only    solo usa el precompilado: si no vale, sale con 3 sin
#                      compilar (no hace falta --seed). Lo usa install.sh para
#                      saltarse la semilla cuando no hace falta (#151).
#   --one-step         analiza y compila el C++ en un solo proceso, sin pasar por
#                      el IR en disco: lo más rápido para iterar sobre compiler/
#                      con un compilador reciente como semilla (#344)
#
# ESTATIC_COMPILER_JOBS=N: procesos de análisis (por defecto 1).
#
# Si native-cpp/prebuilt/<plataforma>/compiler/ existe y su huella (sha256 de
# la semilla, compiler/ y runtime/) coincide con el checkout, se copia en vez
# de compilar. Si no coincide, o no arranca, se compila.
set -euo pipefail
seed_dir="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$seed_dir/.." && pwd)"
source "$root/compiler/native/progress.sh"
ETSC_CLI_SCOPE=${ETSC_CLI_SCOPE:-compiler}

seed="" out="" force=0 static=0 update_prebuilt=0 prebuilt_only=0 one_step=0 opt=-O1
while (($#)); do
  case "$1" in
    --seed) seed="$2"; shift 2 ;;
    --out) out="$2"; shift 2 ;;
    --force) force=1; shift ;;
    --static) static=1; shift ;;
    --update-prebuilt) update_prebuilt=1; static=1; force=1; opt=-O2; shift ;;
    --prebuilt-only) prebuilt_only=1; shift ;;
    --one-step) one_step=1; shift ;;
    --help) sed -n '2,29p' "$0"; exit 0 ;;
    *) echo "Opción desconocida: $1" >&2; exit 2 ;;
  esac
done
[[ -n $out ]] || { echo "Falta --out" >&2; exit 2; }
case "$(uname -s)" in Darwin) os=darwin ;; *) os=linux ;; esac
arch="$(uname -m)"; [[ $arch == aarch64 ]] && arch=arm64
platform="$os-$arch"
prebuilt="$seed_dir/prebuilt/$platform/compiler"

# Todo lo que determina el binario: native-cpp/prebuilt-inputs.sh.
source "$seed_dir/prebuilt-inputs.sh"
sha256() { prebuilt_sha256 "$@"; }

mkdir -p "$(dirname "$out")"
if ((!force)) && [[ -f $prebuilt/inputs.sha256 ]]; then
  if [[ "$(cat "$prebuilt/inputs.sha256")" == "$(compiler_inputs "$root")" ]] \
     && "$prebuilt/etsc" --version >/dev/null 2>&1; then
    cp "$prebuilt/etsc" "$out"; chmod +x "$out"
    etsc_ok "Compilador precompilado ($platform) · --force-compiler para recompilarlo"
    exit 0
  fi
  ((prebuilt_only)) || etsc_info "El compilador precompilado ($platform) no coincide con las fuentes; se compila"
fi
((prebuilt_only)) && exit 3

[[ -x $seed/etsc ]] || { echo "Falta la semilla en $seed (--seed)" >&2; exit 1; }
work="$(mktemp -d "${TMPDIR:-/tmp}/etsc-compiler.XXXXXX")"
trap 'rm -rf "$work"' EXIT
# La identidad del compilador que se construye: la huella de compiler/. Sin
# ella la cache de sintaxis del compilador publicado no acierta entre procesos.
compiler_fingerprint() {
  local hasher
  if command -v sha256sum >/dev/null 2>&1; then hasher=(sha256sum)
  else hasher=(shasum -a 256); fi
  (cd "$root" && find compiler -type f \( -name '*.ts' -o -name '*.hpp' -o -name '*.cpp' \) \
      -not -name '*.test.ts' | LC_ALL=C sort | while IFS= read -r f; do "${hasher[@]}" "$f"; done) | "${hasher[@]}" | cut -d' ' -f1
}
flags=(--cxx-flag "$opt" --cxx-flag "-I$root")
if ((static)); then
  if [[ $os == linux ]]; then flags+=(--cxx-flag -static)
  else export MACOSX_DEPLOYMENT_TARGET="${MACOSX_DEPLOYMENT_TARGET:-13.3}"; fi
fi
export ESTC_ROOT="${ESTC_ROOT:-$root}"
# Caché persistente entre builds (#179/#180): sintaxis de cada módulo y
# objetos de cada unidad C++. Los nombres C++ son estables, así que un cambio
# en un módulo solo recompila su unidad. ESTATIC_COMPILER_CACHE=off la desactiva.
cache_dir="${ESTATIC_COMPILER_CACHE:-$root/build/.estatic/compiler-cache}"
cache=()
if [[ $cache_dir != off ]]; then mkdir -p "$cache_dir/objects" && cache=(--cache "$cache_dir"); fi
# La huella del compilador va en un objeto aparte, no en -D: así las opciones
# de las unidades no cambian con cada cambio de compiler/ y sus objetos se
# reutilizan. El C++ generado se escribe siempre en el mismo sitio (la ruta
# forma parte de la clave de cada objeto).
build_dir="$work"; [[ $cache_dir != off ]] && build_dir="$cache_dir/build"
mkdir -p "$build_dir"
case "$os" in darwin) id_cxx="${CXX:-clang++}" ;; *) id_cxx="${CXX:-g++}" ;; esac
printf 'extern "C" const char ets_frontend_id[] = "%s";\n' "$(compiler_fingerprint)" > "$build_dir/frontend-id.cpp"
"$id_cxx" -c "$build_dir/frontend-id.cpp" -o "$build_dir/frontend-id.o"
flags+=(--cxx-flag -DESTATIC_FRONTEND_ID_EXTERN --link-flag "$build_dir/frontend-id.o")
# Análisis y compilación C++ en pasos separados: así no están los dos en memoria
# a la vez (el análisis de compiler/ ocupa varios GB).
# Con --one-step van juntos (un compilador posterior a #344 ocupa 1 o 2 GB).
default_jobs="$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 1)"
if (( default_jobs > 4 )); then default_jobs=4; fi
# Limitar también por memoria disponible: cada unidad C++ del compilador puede
# superar los 3-4 GB al compilarse con g++ (hallazgo #28).
mem_avail_mb=0
if [[ -r /proc/meminfo ]]; then
  mem_avail_kb="$(awk '/^MemAvailable:/ { avail=$2 } /^MemFree:/ { free=$2 } END { if (avail) print avail; else if (free) print free }' /proc/meminfo 2>/dev/null || true)"
  [[ -n $mem_avail_kb ]] && mem_avail_mb=$(( mem_avail_kb / 1024 ))
elif command -v sysctl >/dev/null 2>&1; then
  mem_bytes="$(sysctl -n hw.memsize 2>/dev/null || echo 0)"
  [[ $mem_bytes -gt 0 ]] && mem_avail_mb=$(( mem_bytes / 1024 / 1024 ))
fi
if (( mem_avail_mb > 0 )); then
  mem_jobs=$(( mem_avail_mb / 4096 ))
  (( mem_jobs < 1 )) && mem_jobs=1
  if (( default_jobs > mem_jobs )); then default_jobs=$mem_jobs; fi
  if [[ -z ${ETSC_CXX_JOBS:-} ]]; then
    export ETSC_CXX_JOBS="$default_jobs"
  fi
fi
compiler_jobs="${ESTATIC_COMPILER_JOBS:-$default_jobs}"
if ((one_step)); then
  etsc_spin "Analizar y construir el compilador" "$seed/etsc" "$root/compiler/driver/main.ts" \
    --build -o "$build_dir/etsc.cpp" --binary "$work/etsc" ${cache[@]+"${cache[@]}"} --jobs "$compiler_jobs" \
    "${flags[@]}" --no-progress
else
  etsc_spin "Semilla · analizar compiler/" "$seed/etsc" "$root/compiler/driver/main.ts" \
    --check --emit-ir "$work/driver.ir.json" ${cache[@]+"${cache[@]}"} --jobs "$compiler_jobs" --no-progress
  etsc_spin "Semilla · construir el compilador" "$seed/etsc" \
    --from-ir "$work/driver.ir.json" --build -o "$build_dir/etsc.cpp" --binary "$work/etsc" ${cache[@]+"${cache[@]}"} \
    "${flags[@]}" --no-progress
fi
[[ -x $work/etsc ]] || { echo "La generación 2 no produjo un ejecutable." >&2; exit 1; }
cp "$work/etsc" "$out"; chmod +x "$out"

if ((update_prebuilt)); then
  mkdir -p "$prebuilt"
  cp "$work/etsc" "$prebuilt/etsc"
  strip "$prebuilt/etsc" 2>/dev/null || true
  compiler_inputs "$root" > "$prebuilt/inputs.sha256"
  etsc_info "Compilador precompilado actualizado en native-cpp/prebuilt/$platform/compiler"
fi
