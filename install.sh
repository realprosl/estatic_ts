#!/usr/bin/env bash
#
# install.sh — instala el compilador nativo `etsc` a partir de la semilla C++.
#
# La semilla es `native-cpp/compiler/unity.cpp`: el C++ que el compilador de
# `compiler/` genera de sí mismo. Compilada, es un `etsc` completo que compila
# `compiler/` (generación 2); ese es el `etsc` que se publica en <prefix>/bin.
# El runtime (`runtime/`) y las cabeceras de frontera (`compiler/modules/`) se
# usan desde su sitio canónico.
#
# No requiere Node.js ni TypeScript, ni para instalar ni para regenerar la
# semilla (native-cpp/regenerate.sh).
#
# Uso:  ./install.sh [--prefix /usr/local] [--cxx g++]
#  o, sin clonar el repositorio:
#   curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | bash
#
set -euo pipefail

# --- Submodulos: el compilador vive en varios repos (compiler/ast, parser, checker, ir, backend) ---
_here="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
# Todo lo que escribe el instalador (y los scripts que llama) lleva la etiqueta
# [install]. En un terminal con color la etiqueta es el indicador: un destello
# morado la recorre mientras el paso trabaja y queda verde si salio bien o roja si
# fallo; sin color (tuberia, CI) cada paso termina con ✓ o ✗. Con `curl | bash`
# todavia no hay repositorio: se usan unas versiones minimas de los mismos helpers.
export ETSC_CLI_SCOPE=install
if [ -n "$_here" ] && [ -f "$_here/compiler/native/progress.sh" ]; then
  source "$_here/compiler/native/progress.sh"
else
  _color() { [[ -t 2 && ! ${NO_COLOR+x} && ${TERM:-} != dumb && -z ${CI:-} ]]; }
  _mark() {
    if _color; then printf '\033[1;%sm[install]\033[0m %s\n' "$2" "$3" >&2; else printf '[install] %s %s\n' "$1" "$3" >&2; fi
  }
  etsc_info() { if _color; then printf '\033[35m[install]\033[0m %s\n' "$*" >&2; else printf '[install] %s\n' "$*" >&2; fi; }
  etsc_ok() { _mark '✓' 32 "$*"; }
  etsc_warn() { _mark '!' 33 "$*"; }
  etsc_error() { _mark '✗' 31 "$*"; }
  etsc_begin() { etsc_info "> $*"; }
  etsc_done() { etsc_ok "$*"; }
  # Mismo barrido morado que compiler/native/progress.sh (misma paleta y estela).
  etsc_spin() {
    local label=$1 started=$SECONDS status=0 pid frame=0 text i n span pos dir d out lv=(183 177 171 135 99 93 57 54)
    shift
    if _color; then
      "$@" & pid=$!
      trap 'kill "$pid" 2>/dev/null; printf "\r\033[2K\033[0m" >&2; exit 130' INT TERM
      text='[install]'; n=${#text}; span=$(( (n - 1) * 2 ))
      while kill -0 "$pid" 2>/dev/null; do
        pos=$(( frame % (span * 2) )); dir=1
        if (( pos > span )); then pos=$(( span * 2 - pos )); dir=-1; fi
        out=''
        for (( i = 0; i < n; i++ )); do
          d=$(( i * 2 - pos ))
          if (( d * dir > 0 )); then d=$(( d * 3 )); fi
          if (( d < 0 )); then d=$(( -d )); fi
          if (( d > 7 )); then d=7; fi
          if (( d == 0 )); then out+=$'\033[1m'; else out+=$'\033[22m'; fi
          out+=$'\033[38;5;'"${lv[d]}"m"${text:i:1}"
        done
        printf '\r\033[2K%s\033[0m %s' "$out" "$label" >&2
        frame=$((frame + 1)); sleep 0.05
      done
      wait "$pid" || status=$?
      trap - INT TERM
      printf '\r\033[2K' >&2
    else
      etsc_info "> $label"; "$@" || status=$?
    fi
    if (( status == 0 )); then etsc_ok "$label ($((SECONDS - started)) s)"; else etsc_error "$label ($((SECONDS - started)) s)"; fi
    return "$status"
  }
fi
if [ -n "$_here" ] && [ -f "$_here/.gitmodules" ] && [ ! -f "$_here/compiler/parser/index.ts" ]; then
  # Sin la salida de git ("Cloning into", "Submodule path ..."): solo se muestra si falla.
  _git_log="$(mktemp "${TMPDIR:-/tmp}/estatic-git.XXXXXX")"
  _fetch_submodules() { git -C "$_here" submodule update --quiet --init --recursive --depth 1 >"$_git_log" 2>&1; }
  etsc_spin "Descargando los submódulos del compilador" _fetch_submodules || { cat "$_git_log" >&2; rm -f "$_git_log"; etsc_error "faltan los submódulos; ejecuta: git submodule update --init --recursive"; exit 1; }
  rm -f "$_git_log"
fi

# --- Instalacion remota: curl -fsSL .../install.sh | bash ---------------------
# Sin el repositorio al lado (script leido de stdin o copiado suelto), se clona
# lo minimo en un directorio temporal, se instala desde ahi y se borra. La
# instalacion usa los precompilados de la rama `prebuilt` como siempre.
script_dir=""
[ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ] && script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -z "$script_dir" ] || [ ! -f "$script_dir/native-cpp/build-all.sh" ]; then
  for arg in "$@"; do [ "$arg" = "--help" ] && { echo "Uso: curl -fsSL https://raw.githubusercontent.com/realprosl/estatic_ts/main/install.sh | bash -s -- [opciones]"; echo "Las opciones son las de ./install.sh --help."; exit 0; }; done
  command -v git >/dev/null 2>&1 || { etsc_error "hace falta git para descargar estatic_ts."; exit 1; }
  remote="${ESTC_REPO:-https://github.com/realprosl/estatic_ts.git}"
  ref="${ESTC_REF:-main}"
  checkout="$(mktemp -d "${TMPDIR:-/tmp}/estatic-install.XXXXXX")"
  status=0
  _git_log="$checkout/git.log"
  _clone_repository() { git clone -q --depth 1 --single-branch --recurse-submodules --shallow-submodules --branch "$ref" "$remote" "$checkout/estatic_ts" >"$_git_log" 2>&1; }
  if etsc_spin "Descargando estatic_ts ($ref)" _clone_repository; then
    # stdin desde /dev/null: con `curl | bash` el resto del script sigue en el pipe.
    bash "$checkout/estatic_ts/install.sh" "$@" </dev/null || status=$?
  else
    cat "$_git_log" >&2; etsc_error "no se pudo clonar $remote ($ref)"; status=1
  fi
  rm -rf "$checkout"
  exit "$status"
fi

repo_dir="$script_dir"
seed_dir="$repo_dir/native-cpp"
prefix="/usr/local"
cxx="${CXX:-g++}"
ar_tool="${AR:-ar}"

usage() {
  cat <<'EOF'
Uso: ./install.sh [--prefix /usr/local] [--cxx g++] [--seed BIN] [--seed-only] [--force-seed] [--force-compiler] [--system-deps]

Compila la semilla C++ de native-cpp/ y con ella compila compiler/, y
publica el ejecutable resultante como el compilador nativo etsc.

  --prefix DIR     donde instalar (por defecto /usr/local)
  --cxx COMPILADOR compilador C++20 (por defecto g++, o $CXX)
  --seed BIN       usar ese etsc (semilla ya compilada) en vez de construirla
  --seed-only      publicar la semilla sin la generacion 2 (compilador rapido)
  --force-seed     recompilar la semilla aunque haya una precompilada valida
  --force-compiler recompilar el compilador de compiler/ aunque haya uno
                   precompilado valido (alias: --force-compile)
  --force          las dos cosas: --force-seed y --force-compiler
  --system-deps    no descargar ni compilar las dependencias del runtime
                   (zlib, libuuid, OpenSSL, libuv, libcurl, Drogon): usar las del sistema
                   (para empaquetadores; los fallos de precompilacion solo avisan)
  --help           esta ayuda (lista todas las opciones)

Por defecto se descargan (rama `prebuilt`, native-cpp/fetch-prebuilt.sh) y usan
las versiones precompiladas de native-cpp/prebuilt/<plataforma>
(Linux x86_64, macOS arm64) de la semilla y del compilador, cada una solo si su
huella coincide con las fuentes; si no hay o esta desfasada, se compila.

Las dependencias nativas del runtime (zlib, libuuid, OpenSSL, libuv, libcurl y
Drogon con jsoncpp y trantor) se descargan y compilan aqui, en las versiones de
scripts/runtime-deps.versions, dentro de la carpeta de esta version
(<prefix>/lib/estc/releases/<version>/build/libs): los programas no dependen de
las librerias del sistema y varias versiones instaladas no se pisan. Las fuentes y
lo compilado se reutilizan en ~/.cache/estc/deps ($ESTC_DEPS_CACHE), asi que
`etsc update` solo recompila lo que cambia de version. Si una no se descarga o no
compila, la instalacion falla.

No requiere Node.js. Requisitos: un compilador C++20, `ar`, git, cmake, make,
perl. Ninguna libreria de desarrollo. El runtime se precompila durante la
instalacion.
EOF
}

fail() { etsc_error "$*"; exit 1; }

seed_only=0
seed_bin=""
force_seed=0
force_compiler=0
system_deps=0
[ "${ESTC_SYSTEM_DEPS:-0}" = 1 ] && system_deps=1
while [ $# -gt 0 ]; do
  case "$1" in
    --help) usage; exit 0 ;;
    --seed-only) seed_only=1; shift ;;
    --force-seed|--no-prebuilt) force_seed=1; shift ;;
    --force-compiler|--force-compile) force_compiler=1; shift ;;
    --force) force_seed=1; force_compiler=1; shift ;;
    --system-deps) system_deps=1; shift ;;
    --prefix|--cxx|--seed)
      [ $# -ge 2 ] || fail "Opcion sin valor: $1"
      case "$1" in
        --prefix) prefix="$2" ;;
        --cxx) cxx="$2" ;;
        --seed) seed_bin="$2" ;;
      esac
      shift 2 ;;
    *) fail "Opcion invalida: $1" ;;
  esac
done

case "$prefix" in /*) ;; *) prefix="$PWD/$prefix" ;; esac

command -v "$cxx" >/dev/null 2>&1 || fail "No se encuentra el compilador '$cxx'. Instala g++ o usa --cxx."
command -v "$ar_tool" >/dev/null 2>&1 || fail "No se encuentra '$ar_tool'. Forma parte de binutils."
[ -d "$seed_dir" ] || fail "Falta la semilla C++ en $seed_dir. Clona el repositorio completo."

if command -v sha256sum >/dev/null 2>&1; then
  hash_file() { sha256sum "$1" | cut -d" " -f1; }
  hash_stdin() { sha256sum | cut -d" " -f1; }
elif command -v shasum >/dev/null 2>&1; then
  hash_file() { shasum -a 256 "$1" | cut -d" " -f1; }
  hash_stdin() { shasum -a 256 | cut -d" " -f1; }
else
  fail "Hace falta sha256sum o shasum para verificar la instalacion."
fi

work="$repo_dir/build/install-$$"
cleanup() { rm -rf "$work"; }
trap cleanup EXIT

# --- Proteccion: no pisar una distribucion o un comando ajeno ---------------
library="$prefix/lib/estc"
current="$library/current"
destination="$prefix/bin/etsc"
legacy="$prefix/bin/estc"

if [ -e "$current" ] && [ ! -L "$current" ]; then
  fail "No se sobrescribe un directorio ajeno: $current"
fi
if [ -L "$current" ]; then
  format=""
  [ -f "$current/installation.json" ] && format="$(sed -n 's/.*"format"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$current/installation.json" | head -1)"
  [ "$format" = "estc-install-1" ] || fail "No se sustituye una distribucion ajena: $current"
  # El comando legacy `estc` se retira solo si la instalacion ACTUAL lo
  # declara suyo. Hay que decidirlo antes de publicar: `current` pasara a
  # apuntar a la distribucion nueva, con otro hash.
  legacy_hash="$(sed -n 's/.*"commandHash"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$current/installation.json" | head -1)"
  if [ -e "$legacy" ] && [ "$legacy_hash" = "$(hash_file "$legacy")" ]; then
    owned_legacy=1
  else
    owned_legacy=0
  fi
else
  owned_legacy=0
fi
if [ -e "$destination" ]; then
  owned=0
  if [ -f "$current/installation.json" ]; then
    expected="$(sed -n 's/.*"commandHash"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$current/installation.json" | head -1)"
    [ "$expected" = "$(hash_file "$destination")" ] && owned=1
  fi
  [ "$owned" -eq 1 ] || fail "No se sobrescribe un comando ajeno: $destination; usa otro --prefix"
fi

case "$(uname -s)" in Darwin) platform_os=darwin ;; *) platform_os=linux ;; esac
platform_arch="$(uname -m)"; [ "$platform_arch" = aarch64 ] && platform_arch=arm64
platform="$platform_os-$platform_arch"
mkdir -p "$work/native"

# --- Atajo (#151): compilador precompilado sin semilla -----------------------
# En el caso normal (main y plataforma soportada) basta el compilador
# precompilado de la rama `prebuilt`: se descarga solo el de esta plataforma y,
# si su huella coincide con las fuentes, se instala sin descargar ni preparar
# la semilla. Si no vale, se sigue por el camino completo.
fast=0
if [ "$seed_only" -eq 0 ] && [ "$force_compiler" -eq 0 ] && [ -z "$seed_bin" ]; then
  etsc_spin "Descargando el compilador precompilado ($platform)" bash "$seed_dir/fetch-prebuilt.sh" --platform "$platform" --compiler-only
  if ESTC_ROOT="$repo_dir" CXX="$cxx" bash "$seed_dir/build-compiler.sh" \
       --prebuilt-only --out "$work/generation/etsc"; then
    fast=1
    rm -f "$work/native/etsc"; cp "$work/generation/etsc" "$work/native/etsc"; chmod +x "$work/native/etsc"
    etsc_ok "La semilla no hace falta: compilador precompilado válido ($platform)"
  fi
fi

if [ "$fast" -eq 0 ]; then
# Los precompilados se descargan de la rama `prebuilt` (no estan en main).
if [ "$force_seed" -eq 0 ] || [ "$force_compiler" -eq 0 ]; then
  etsc_spin "Descargando los precompilados ($platform)" bash "$seed_dir/fetch-prebuilt.sh" --platform "$platform"
fi
etsc_begin "Preparando la semilla C++20"
# native-cpp/build-all.sh es el unico sitio que construye la semilla: por
# defecto usa la precompilada de native-cpp/prebuilt/<plataforma> si coincide
# con las fuentes y, si no (o con --force-seed), la compila.
seed_args=(--out "$work/native" --cxx "$cxx")
[ "$force_seed" -eq 1 ] && seed_args+=(--force)
if [ -n "$seed_bin" ]; then
  [ -x "$seed_bin" ] || fail "Semilla inexistente: $seed_bin"
  rm -f "$work/native/etsc"; cp "$seed_bin" "$work/native/etsc"; chmod +x "$work/native/etsc"
  etsc_info "Usando la semilla proporcionada: $seed_bin"
else
  bash "$seed_dir/build-all.sh" "${seed_args[@]}"
fi
etsc_done "Semilla lista"

# --- Generacion 2: la semilla compila compiler/ ------------------------------
# La semilla es el generador: con ella se compila `compiler/` y el ejecutable
# resultante es el compilador que se instala. Asi
# el `etsc` publicado refleja siempre el codigo actual de `compiler/`, y no el
# snapshot C++ de la semilla, que puede quedar desfasado.
#
# Con --seed-only se conserva el comportamiento anterior (publicar la
# semilla) para quien solo quiere el compilador rapido sin Node.
if [ "$seed_only" -eq 0 ]; then
  etsc_begin "Generación 2 · compilador de compiler/"
  # native-cpp/build-compiler.sh: por defecto usa el compilador precompilado de
  # native-cpp/prebuilt/<plataforma>/compiler si coincide con las fuentes; si no
  # (o con --force-compiler), lo compila con la semilla.
  compiler_args=(--seed "$work/native" --out "$work/generation/etsc")
  [ "$force_compiler" -eq 1 ] && compiler_args+=(--force)
  ESTC_ROOT="$repo_dir" CXX="$cxx" bash "$seed_dir/build-compiler.sh" "${compiler_args[@]}"
  # El ejecutable de la generacion 2 sustituye a la semilla como comando
  # publicado: es el que implementa el codigo actual de compiler/.
  # Borrar antes de copiar: si algún proceso aún ejecuta la semilla, sobrescribirla
  # falla con "Text file busy"; borrarla (unlink) siempre se puede.
  rm -f "$work/native/etsc"
  cp "$work/generation/etsc" "$work/native/etsc"
  chmod +x "$work/native/etsc"
  etsc_done "Compilador de compiler/ listo"
fi

fi # fast

command_hash="$(hash_file "$work/native/etsc")"

# --- Publicacion ------------------------------------------------------------
etsc_begin "Publicando en $prefix"
stage="$library/.install-$$"
mkdir -p "$stage/native" "$stage/templates"

# Runtime unico del repositorio: el mismo que usan la semilla y compiler/.
cp -R "$repo_dir/runtime" "$stage/runtime"
# Generated bootstrap C++ includes these native boundary headers by this path.
# Ship only headers, without the ETS/TS compiler sources or native driver.
mkdir -p "$stage/compiler/modules"
find "$repo_dir/compiler/modules" -maxdepth 1 -type f \
  \( -name '*.hpp' -o -name '*.h' \) -exec cp {} "$stage/compiler/modules/" \;
cp -R "$repo_dir/types" "$stage/types"
cp -R "$repo_dir/messages" "$stage/messages"
cp -R "$seed_dir/templates/." "$stage/templates/"
# Las declaraciones canonicas son la unica fuente de verdad.
cp "$repo_dir/types/estatic.d.ts" "$stage/templates/types/estatic.d.ts"
# Las declaraciones de los modulos del runtime tambien estan generadas: la
# semilla (con `--seed` se publica su driver) copia las plantillas, asi que
# tienen que ir al dia.
if [ -f "$repo_dir/types/estatic-modules.d.ts" ]; then
  cp "$repo_dir/types/estatic-modules.d.ts" "$stage/templates/types/estatic-modules.d.ts"
fi

# native/frontend: adaptador del protocolo fuente->IR (JSON por stdout) que usan
# las herramientas de compiler/*.ts, sobre el etsc instalado.
cat > "$stage/native/frontend" <<'FRONTEND'
#!/usr/bin/env bash
set -euo pipefail
home="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d "${TMPDIR:-/tmp}/etsc-frontend.XXXXXX")"
trap 'rm -rf "$work"' EXIT
# <prefijo>/lib/estc/{current,releases/ID} -> <prefijo>/bin/etsc. Se recorta la
# ruta en vez de subir con ../ (current es un enlace simbólico) y así el prefijo
# se puede mover.
prefix="${home%/lib/estc/*}"
ESTC_ROOT="${ESTC_ROOT:-$home}" "$prefix/bin/etsc" "$@" --check --emit-ir "$work/project.ir.json" --no-progress
cat "$work/project.ir.json"
FRONTEND
chmod +x "$stage/native/frontend"
cp "$repo_dir/package.json" "$stage/package.json"

# El compilador instalado usa el compilador que se pidio al instalar.
if [ -f "$stage/templates/estatic.config.json" ]; then
  cxx_esc="$(printf '%s' "$cxx" | sed 's/[&|\\]/\\&/g')"
  sed "s|\"command\": \"[^\"]*\"|\"command\": \"$cxx_esc\"|" "$stage/templates/estatic.config.json" > "$stage/templates/estatic.config.json.tmp"
  mv "$stage/templates/estatic.config.json.tmp" "$stage/templates/estatic.config.json"
fi

version="$(cd "$stage" && find . -type f | LC_ALL=C sort | while IFS= read -r file; do printf '%s %s\n' "$file" "$(hash_file "$file")"; done | hash_stdin)"
version="${version:0:24}"

# Versión del paquete para `etsc --version` (#143).
package_version="$(sed -n 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$repo_dir/package.json" | head -1)"
package_revision="$(sed -n 's/^[[:space:]]*"estaticRevision"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$repo_dir/package.json" | head -1)"
printf '{\n  "format": "estc-install-1",\n  "version": "%s",\n  "packageVersion": "%s",\n  "revision": "%s",\n  "compiler": "%s",\n  "native": true,\n  "frontend": "native/frontend",\n  "commandHash": "%s"\n}\n' \
  "$version" "$package_version" "$package_revision" "$cxx" "$command_hash" > "$stage/installation.json"

# --- Dependencias nativas del runtime (#485) ------------------------------------
# OpenSSL, libuv, libcurl y Drogon (con jsoncpp y trantor) se descargan y compilan
# aqui, en las versiones de scripts/runtime-deps.versions, dentro de la carpeta de
# ESTA version (<release>/build/libs): el driver las usa en vez de las del
# sistema. Se hace antes de publicar: si una falla, no se publica nada.
cp "$repo_dir/scripts/runtime-deps.versions" "$stage/runtime-deps.versions"
if [ "$system_deps" -eq 0 ]; then
  mkdir -p "$stage/build/libs"
  deps_list="$(bash "$repo_dir/scripts/build-runtime-deps.sh" --list)" || { rm -rf "${stage:?}"; fail "no se pudo leer la lista de dependencias del runtime"; }
  while IFS='|' read -r dep_name dep_label; do
    [ -n "$dep_name" ] || continue
    if ! etsc_spin "Dependencias del runtime · $dep_label" \
         bash "$repo_dir/scripts/build-runtime-deps.sh" --out "$stage/build/libs" --only "$dep_name" --cxx "$cxx"; then
      rm -rf "${stage:?}"
      fail "no se pudo compilar $dep_label; la instalacion no se ha publicado. Para usar las librerias del sistema: --system-deps"
    fi
  done <<<"$deps_list"
else
  etsc_warn "--system-deps: se usaran zlib, libuuid, OpenSSL, libuv, libcurl y Drogon del sistema"
fi

mkdir -p "$library/releases" "$(dirname "$destination")"
release="$library/releases/$version-$$"
mv "$stage" "$release"

# El puntero `current` se sustituye de forma atomica.
pointer="$library/.current-$$"
ln -sfn "releases/$(basename "$release")" "$pointer"
mv -T "$pointer" "$current" 2>/dev/null || { rm -f "$current"; mv "$pointer" "$current"; }

# El comando se publica de forma atomica.
command_tmp="$(dirname "$destination")/.etsc-$$"
cp "$work/native/etsc" "$command_tmp"
chmod +x "$command_tmp"
mv -T "$command_tmp" "$destination" 2>/dev/null || { rm -f "$destination"; mv "$command_tmp" "$destination"; }

# El comando legacy `estc` lo elimina esta distribucion si era suyo, y el
# `nativo` de la v1 si su manifiesto declara que le pertenece.
if [ "$owned_legacy" -eq 1 ] && [ -e "$legacy" ]; then
  rm -f "$legacy"
fi
legacy_nativo="$prefix/bin/nativo"
legacy_nativo_manifest="$prefix/lib/nativo/current/installation.json"
if [ -e "$legacy_nativo" ] && [ -f "$legacy_nativo_manifest" ]; then
  legacy_format="$(sed -n 's/.*"format"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$legacy_nativo_manifest" | head -1)"
  legacy_nativo_hash="$(sed -n 's/.*"commandHash"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$legacy_nativo_manifest" | head -1)"
  if [ "$legacy_format" = "nativo-install-1" ] && [ "$legacy_nativo_hash" = "$(hash_file "$legacy_nativo")" ]; then
    rm -f "$legacy_nativo"
  fi
fi

etsc_done "Publicado en $prefix"

# --- Limpieza de versiones antiguas (#28) ------------------------------------
# Conserva las dos últimas versiones en <prefix>/lib/estc/releases (la actual y
# la inmediatamente anterior) para evitar acumular cientos de MB tras `etsc update`.
prune_old_releases() {
  local releases_dir="$library/releases"
  [ -d "$releases_dir" ] || return 0
  local current_base=""
  [ -L "$current" ] && current_base="$(basename "$(readlink "$current")")"
  local kept=0
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    if [ "$name" = "$current_base" ]; then
      kept=$((kept + 1))
      continue
    fi
    if [ "$kept" -lt 2 ]; then
      kept=$((kept + 1))
      continue
    fi
    rm -rf "${releases_dir:?}/${name:?}"
  done < <(ls -1t "$releases_dir" 2>/dev/null || true)
}

# --- Runtime precompilado ----------------------------------------------------
# Los .cpp del runtime se compilan una vez aqui y quedan dentro de la
# distribucion (<release>/build/objects), de solo lectura y comunes a todos los
# usuarios: etsc los busca ahi antes que en su cache (~/.cache/estc/objects).
# Se compila un proyecto de prueba creado con `etsc init`, asi los objetos
# llevan los flags por defecto de estatic.config.json.
probe="$work/probe"
# Todo el calentamiento va en una funcion para pasarlo por etsc_spin (la etiqueta
# [install] se anima mientras compila). Con las dependencias propias, cualquier
# libreria que no precompile hace fallar la instalacion; con --system-deps solo
# avisa. El recuento queda en un fichero porque la funcion corre en un subproceso.
warm_runtime() {
  mkdir -p "$release/build/objects"
  if ESTC_ROOT="$current" "$destination" init "$probe" >"$work/warm.log" 2>&1; then
    cat > "$probe/src/main.ts" <<'EOF'
import http from "estatic:http";
import process from "estatic:process";
async function main(): Promise<void> {
  const server = http.createServer();
  process.stdin.on("data", (chunk: string): void => { print(chunk); });
  print("runtime listo");
}
await main();
EOF
  fi
  if ! { [ -f "$probe/estatic.config.json" ] && (cd "$probe" && ESTC_ROOT="$current" ESTC_OBJECT_CACHE="$release/build/objects" "$destination" build --no-progress) >>"$work/warm.log" 2>&1; }; then
    return 1
  fi
  # Librerias estatic: precompiladas (#377): cada modulo es una unidad propia
  # (su cabecera solo depende de el), asi que su objeto sirve a cualquier
  # proyecto con los flags por defecto.
  libraries_ok=0
  libraries_failed=0
  while IFS='|' read -r library_name source; do
    [ -n "$library_name" ] || continue
    printf '%s\n' "$source" > "$probe/src/main.ts"
    if (cd "$probe" && ESTC_ROOT="$current" ESTC_OBJECT_CACHE="$release/build/objects" "$destination" build --no-progress) >>"$work/warm.log" 2>&1; then
      libraries_ok=$((libraries_ok + 1))
    else
      libraries_failed=$((libraries_failed + 1))
      if [ "$system_deps" -eq 0 ]; then
        etsc_error "estatic:$library_name no se precompiló"
      else
        etsc_warn "estatic:$library_name no se precompiló (se compilará al primer uso)"
      fi
    fi
  done <<'LIBRARIES'
fs|import { existsSync } from "estatic:fs"; print(existsSync("/"));
net|import { listen } from "estatic:net"; print(listen(0, "127.0.0.1").isOk());
tls|import { createServer } from "estatic:tls"; print(createServer({ cert: "", key: "" }).isOk());
dns|import { lookup } from "estatic:dns"; async function main(): Promise<void> { const r = await lookup("localhost"); print(r.isOk()); } await main();
child_process|import { spawnSync } from "estatic:child_process"; print(spawnSync("true", []).status);
fetch|import fetch from "estatic:fetch"; async function main(): Promise<void> { const r = await fetch("http://127.0.0.1:1/"); print(r.isOk()); } await main();
date|import { now } from "estatic:date"; print(now() > 0);
json|import { parse } from "estatic:json"; print(parse("1").isOk());
path|import { normalize } from "estatic:path"; print(normalize("/a/../b"));
process|import { argumentCount } from "estatic:process"; print(argumentCount());
regexp|import RegExp from "estatic:regexp"; print(new RegExp("a").test("a"));
terminal|import { isTTY } from "estatic:terminal"; print(isTTY());
number|import { toFixed } from "estatic:number"; print(toFixed(1.5, 1));
math|import { PI } from "estatic:math"; print(PI);
LIBRARIES
  if [ "$system_deps" -eq 0 ] && [ "$libraries_failed" -gt 0 ]; then
    return 1
  fi
  # Cabeceras precompiladas del runtime (#450): son dos y fijas (con y sin
  # asincronia), asi que valen para cualquier proyecto con los flags por defecto.
  rm -rf "$release/build/pch"
  for source in 'print(1);' 'async function main(): Promise<void> { await sleep(0); } await main();'; do
    printf '%s\n' "$source" > "$probe/src/main.ts"
    (cd "$probe" && ESTC_ROOT="$current" ESTC_OBJECT_CACHE="$release/build/objects" ESTATIC_PCH_SYNC=1 "$destination" build --no-progress) >>"$work/warm.log" 2>&1 \
      || etsc_warn "no se pudo precompilar la cabecera del runtime (se creará al primer uso)"
  done
  # Lo mismo con excepciones (#533): el runtime se compila con otros flags.
  for source in 'throw new Error("x");' 'async function main(): Promise<void> { await sleep(0); throw new Error("x"); } await main();'; do
    printf '%s\n' "$source" > "$probe/src/main.ts"
    (cd "$probe" && ESTC_ROOT="$current" ESTC_OBJECT_CACHE="$release/build/objects" ESTATIC_PCH_SYNC=1 "$destination" build --exceptions --no-progress) >>"$work/warm.log" 2>&1 \
      || etsc_warn "no se pudo precompilar el runtime con excepciones (se compilará al primer uso)"
  done
  printf '%s\n' "$libraries_ok" > "$work/libraries.ok"
}
if etsc_spin "Preparando el runtime · libuv, red, HTTP y regex" warm_runtime; then
  etsc_info "Runtime precompilado: $(find "$release/build/objects" -name '*.o' | wc -l | tr -d ' ') objetos, $(cat "$work/libraries.ok") librerías estatic:"
else
  sed 's/^/    /' "$work/warm.log" >&2 || true
  if [ "$system_deps" -eq 0 ]; then
    fail "no se pudo precompilar el runtime con las dependencias incluidas; revisa el registro anterior"
  fi
  etsc_warn "no se pudo precompilar el runtime; el compilador lo hará al primer uso"
fi

# --- Bindings de la distribucion (#215) ----------------------------------------
# runtime/bindings/<nombre>/ trae codigo C/C++ propio (seccion "native" de su
# estatic.config.json). Su .a se compila aqui una vez, dentro de la distribucion;
# un programa solo lo enlaza si importa la binding (estatic:<nombre>).
if [ -d "$current/runtime/bindings" ]; then
  prepare_bindings() { ESTC_ROOT="$current" "$destination" --prepare-bindings >"$work/bindings.log" 2>&1; }
  if etsc_spin "Preparando las bindings" prepare_bindings; then
    while IFS= read -r line; do etsc_warn "$line"; done < <(grep '^omitida binding' "$work/bindings.log" || true)
    etsc_info "Bindings precompiladas: $(grep -c '^binding ' "$work/bindings.log" | tr -d ' ')"
  else
    etsc_warn "no se pudieron precompilar las bindings; se compilarán al primer uso"
    sed 's/^/    /' "$work/bindings.log" >&2 || true
  fi
fi

prune_old_releases

etsc_ok "Instalado: $destination"
etsc_info "Prueba: etsc init proyecto · cd proyecto · etsc build · etsc run"
