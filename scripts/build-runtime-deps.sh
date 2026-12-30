#!/usr/bin/env bash
#
# scripts/build-runtime-deps.sh — descarga y compila las dependencias nativas del
# runtime (#485): zlib, libuuid, OpenSSL, libuv, libcurl y Drogon (con jsoncpp y trantor), en las
# versiones fijadas en scripts/runtime-deps.versions, como librerias estaticas.
#
# Uso: scripts/build-runtime-deps.sh --out DIR [--only NOMBRE[,NOMBRE]] [--cxx g++]
#                                    [--jobs N] [--cache DIR]
#      scripts/build-runtime-deps.sh --list
#
#   --out DIR    donde dejar <nombre>/{include,lib}; install.sh usa <release>/build/libs
#                y en un checkout de desarrollo vale `--out build/libs`
#   --only       solo esas dependencias (zlib, uuid, openssl, libuv, curl, drogon)
#   --list       imprime `nombre|descripcion`, una por linea, en orden de compilacion
#   --cache DIR  fuentes descargadas y compilaciones reutilizables entre
#                versiones (por defecto ~/.cache/estc/deps, o $ESTC_DEPS_CACHE)
#
# Falla (salida distinta de 0) en cuanto una dependencia no se descarga o no
# compila, y dice por que: nunca deja un runtime a medias.
#
# Requisitos de construccion del sistema: git, cmake, make, perl, ar y un compilador
# C++20. Nada de librerias de desarrollo: zlib y libuuid tambien se compilan aqui.
# Se comprueban antes de empezar.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=runtime-deps.versions
source "$here/runtime-deps.versions"

order=(zlib openssl libuv curl drogon)
# libuuid solo en Linux/BSD: macOS la trae en libSystem.
if [ "$(uname -s)" != Darwin ]; then order=(zlib uuid openssl libuv curl drogon); fi
describe() {
  case "$1" in
    zlib) echo "zlib $ZLIB_VERSION" ;;
    uuid) echo "libuuid (minima)" ;;
    openssl) echo "OpenSSL $OPENSSL_VERSION" ;;
    libuv) echo "libuv $LIBUV_VERSION" ;;
    curl) echo "libcurl $CURL_VERSION" ;;
    drogon) echo "Drogon $DROGON_VERSION (con jsoncpp $JSONCPP_VERSION y trantor)" ;;
  esac
}
version_of() {
  case "$1" in
    zlib) echo "$ZLIB_VERSION" ;; uuid) echo "$UUID_VERSION" ;;
    openssl) echo "$OPENSSL_VERSION" ;; libuv) echo "$LIBUV_VERSION" ;;
    curl) echo "$CURL_VERSION" ;; drogon) echo "$DROGON_VERSION" ;;
  esac
}

out=""; only=""; cxx="${CXX:-g++}"; jobs=""; list=0
cache="${ESTC_DEPS_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/estc/deps}"
die() { echo "build-runtime-deps: $*" >&2; exit 1; }
while [ $# -gt 0 ]; do
  case "$1" in
    --list) list=1; shift ;;
    --out|--only|--cxx|--jobs|--cache)
      [ $# -ge 2 ] || die "opcion sin valor: $1"
      case "$1" in --out) out="$2" ;; --only) only="$2" ;; --cxx) cxx="$2" ;; --jobs) jobs="$2" ;; --cache) cache="$2" ;; esac
      shift 2 ;;
    --help|-h) sed -n '2,24p' "$0"; exit 0 ;;
    *) die "opcion invalida: $1" ;;
  esac
done

if [ "$list" -eq 1 ]; then
  for name in "${order[@]}"; do printf '%s|%s\n' "$name" "$(describe "$name")"; done
  exit 0
fi
[ -n "$out" ] || die "falta --out DIR"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
case "$cache" in /*) ;; *) cache="$PWD/$cache" ;; esac

selected=("${order[@]}")
if [ -n "$only" ]; then
  selected=()
  IFS=',' read -r -a wanted <<<"$only"
  for name in "${wanted[@]}"; do
    case " ${order[*]} " in *" $name "*) ;; *) die "dependencia desconocida: $name (${order[*]})" ;; esac
  done
  for name in "${order[@]}"; do
    for want in "${wanted[@]}"; do [ "$want" = "$name" ] && selected+=("$name"); done
  done
fi

# --- Requisitos del sistema ----------------------------------------------------
if [ -z "$jobs" ]; then jobs="$(getconf _NPROCESSORS_ONLN 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)"; fi
missing=()
for tool in git cmake make perl ar "$cxx"; do command -v "$tool" >/dev/null 2>&1 || missing+=("$tool"); done
if [ "${#missing[@]}" -gt 0 ]; then
  {
    echo "build-runtime-deps: faltan requisitos para compilar las dependencias del runtime:"
    for item in "${missing[@]}"; do echo "  - $item"; done
    echo "  Debian/Ubuntu: sudo apt install git cmake make perl g++"
    echo "  Fedora:        sudo dnf install git cmake make perl gcc-c++"
    echo "  macOS:         brew install git cmake"
  } >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then sha() { sha256sum; }; else sha() { shasum -a 256; }; fi
tool_id="$( { "$cxx" --version | head -1; uname -sm; } | sha | cut -c1-12)"
work="$(mktemp -d "${TMPDIR:-/tmp}/estc-deps.XXXXXX")"
trap 'rm -rf "${work:?}"' EXIT
mkdir -p "$out" "$cache/src" "$cache/built"
log=/dev/null

fetch() { # name url tag commit [--recurse] -> ruta de las fuentes (cacheadas)
  local name=$1 url=$2 tag=$3 commit=$4 recurse=${5:-} dest="$cache/src/$1-$3"
  if [ ! -d "$dest" ]; then
    local tmp="$dest.tmp.$$"
    rm -rf "${tmp:?}"
    local args=(clone -q --depth 1 --branch "$tag")
    if [ -n "$recurse" ]; then args+=(--recurse-submodules --shallow-submodules); fi
    git "${args[@]}" -- "$url" "$tmp" >>"$log" 2>&1 || { rm -rf "${tmp:?}"; return 1; }
    local actual
    actual="$(git -C "$tmp" rev-parse HEAD 2>/dev/null || true)"
    if [ -n "$commit" ] && [ "$actual" != "$commit" ]; then
      echo "build-runtime-deps: $name ($tag) devolvio commit $actual, pero se fijo $commit" >&2
      rm -rf "${tmp:?}"
      return 1
    fi
    mv "$tmp" "$dest"
  elif [ -n "$commit" ]; then
    local actual
    actual="$(git -C "$dest" rev-parse HEAD 2>/dev/null || true)"
    if [ "$actual" != "$commit" ]; then
      echo "build-runtime-deps: cache de $name ($tag) tiene commit $actual, pero se fijo $commit" >&2
      return 1
    fi
  fi
  printf '%s\n' "$dest"
}

build_zlib() {
  local prefix=$1 src
  src="$(fetch zlib "$ZLIB_URL" "$ZLIB_TAG" "$ZLIB_COMMIT")" || return 1
  cmake -S "$src" -B "$work/zlib" -DCMAKE_BUILD_TYPE=Release -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
    -DCMAKE_INSTALL_PREFIX="$prefix" &&
  cmake --build "$work/zlib" -j"$jobs" && cmake --install "$work/zlib" &&
  rm -f "${prefix:?}"/lib/libz.so* "${prefix:?}"/lib/libz*.dylib "${prefix:?}"/lib/libz.dll* &&
  rm -rf "${prefix:?}/share" "${prefix:?}/lib/pkgconfig"
}

build_uuid() { # libuuid minima del repo: scripts/deps/uuid
  local prefix=$1 dir="$here/deps/uuid"
  mkdir -p "$prefix/include/uuid" "$prefix/lib" &&
  cp "$dir/uuid/uuid.h" "$prefix/include/uuid/uuid.h" &&
  "$cxx" -x c -std=gnu11 -O2 -fPIC -I"$dir" -c "$dir/uuid.c" -o "$work/uuid.o" &&
  ar rcs "$prefix/lib/libuuid.a" "$work/uuid.o"
}

build_openssl() { # prefix
  local prefix=$1 src certs=/etc/ssl
  src="$(fetch openssl "$OPENSSL_URL" "$OPENSSL_TAG" "$OPENSSL_COMMIT")" || return 1
  if [ ! -d /etc/ssl/certs ] && [ -d /etc/pki/tls ]; then certs=/etc/pki/tls; fi
  rm -rf "${work:?}/openssl"
  cp -R "$src" "$work/openssl"
  ( cd "$work/openssl" &&
    ./Configure --prefix="$prefix" --openssldir="$certs" --libdir=lib no-shared no-tests -fPIC &&
    make -j"$jobs" build_libs &&
    make install_dev )
}

build_libuv() {
  local prefix=$1 src
  src="$(fetch libuv "$LIBUV_URL" "$LIBUV_TAG" "$LIBUV_COMMIT")" || return 1
  cmake -S "$src" -B "$work/libuv" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
    -DLIBUV_BUILD_SHARED=OFF -DBUILD_TESTING=OFF -DLIBUV_BUILD_TESTS=OFF -DLIBUV_BUILD_BENCH=OFF \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON -DCMAKE_INSTALL_PREFIX="$prefix" &&
  cmake --build "$work/libuv" -j"$jobs" && cmake --install "$work/libuv"
}

build_curl() {
  local prefix=$1 src ssl="$out/openssl"
  [ -f "$out/zlib/lib/libz.a" ] || { echo "libcurl necesita zlib en $out/zlib (se compila antes)" >&2; return 1; }
  [ -f "$ssl/lib/libssl.a" ] || { echo "libcurl necesita OpenSSL en $ssl (se compila antes)" >&2; return 1; }
  src="$(fetch curl "$CURL_URL" "$CURL_TAG" "$CURL_COMMIT")" || return 1
  cmake -S "$src" -B "$work/curl" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
    -DCURL_USE_OPENSSL=ON -DOPENSSL_ROOT_DIR="$ssl" -DOPENSSL_USE_STATIC_LIBS=TRUE \
    -DCURL_ZLIB=ON -DZLIB_INCLUDE_DIR="$out/zlib/include" -DZLIB_LIBRARY="$out/zlib/lib/libz.a" -DCURL_BROTLI=OFF -DCURL_ZSTD=OFF -DUSE_NGHTTP2=OFF -DUSE_LIBIDN2=OFF \
    -DCURL_USE_LIBPSL=OFF -DCURL_USE_LIBSSH2=OFF -DCURL_USE_LIBSSH=OFF -DCURL_DISABLE_LDAP=ON \
    -DCURL_DISABLE_LDAPS=ON -DBUILD_CURL_EXE=OFF -DBUILD_TESTING=OFF -DENABLE_CURL_MANUAL=OFF \
    -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF -DCMAKE_INSTALL_PREFIX="$prefix" &&
  cmake --build "$work/curl" -j"$jobs" && cmake --install "$work/curl"
}

build_drogon() { # jsoncpp + trantor + Drogon en un mismo prefijo
  local prefix=$1 json drogon ssl="$out/openssl"
  [ -f "$ssl/lib/libssl.a" ] || { echo "Drogon necesita OpenSSL en $ssl (se compila antes)" >&2; return 1; }
  [ -f "$out/zlib/lib/libz.a" ] || { echo "Drogon necesita zlib en $out/zlib (se compila antes)" >&2; return 1; }
  local uuid_args=()
  if [ -f "$out/uuid/lib/libuuid.a" ]; then uuid_args=(-DUUID_DIR="$out/uuid"); fi
  json="$(fetch jsoncpp "$JSONCPP_URL" "$JSONCPP_TAG" "$JSONCPP_COMMIT")" || return 1
  drogon="$(fetch drogon "$DROGON_URL" "$DROGON_TAG" "$DROGON_COMMIT" --recurse)" || return 1
  cmake -S "$json" -B "$work/jsoncpp" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON \
    -DBUILD_OBJECT_LIBS=OFF -DJSONCPP_WITH_TESTS=OFF -DJSONCPP_WITH_POST_BUILD_UNITTEST=OFF \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON -DCMAKE_INSTALL_PREFIX="$prefix" &&
  cmake --build "$work/jsoncpp" -j"$jobs" && cmake --install "$work/jsoncpp" &&
  cmake -S "$drogon" -B "$work/drogon" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DBUILD_EXAMPLES=OFF \
    -DBUILD_CTL=OFF -DBUILD_ORM=OFF -DBUILD_TESTING=OFF -DBUILD_YAML_CONFIG=OFF -DBUILD_BROTLI=OFF \
    -DCMAKE_CXX_STANDARD=20 -DCMAKE_PREFIX_PATH="$prefix" \
    -DOPENSSL_ROOT_DIR="$ssl" -DOPENSSL_USE_STATIC_LIBS=TRUE \
    -DZLIB_INCLUDE_DIR="$out/zlib/include" -DZLIB_LIBRARY="$out/zlib/lib/libz.a" ${uuid_args[@]+"${uuid_args[@]}"} \
    -DCMAKE_INSTALL_PREFIX="$prefix" &&
  cmake --build "$work/drogon" -j"$jobs" && cmake --install "$work/drogon" &&
  rm -rf "${prefix:?}/lib/cmake" "${prefix:?}/lib/pkgconfig" "${prefix:?}/lib/objects-Release"
}

for name in "${selected[@]}"; do
  version="$(version_of "$name")"
  key="$name-$version-r$RECIPE-$tool_id"
  [ "$name" = drogon ] && key="$key-jsoncpp$JSONCPP_VERSION-openssl$OPENSSL_VERSION-zlib$ZLIB_VERSION-uuid$UUID_VERSION"
  [ "$name" = curl ] && key="$key-openssl$OPENSSL_VERSION-zlib$ZLIB_VERSION"
  [ "$name" = uuid ] && key="$name-$version-r$RECIPE-$tool_id-$(sha <"$here/deps/uuid/uuid.c" | cut -c1-12)"
  label="$name $version"
  if [ "$(cat "$out/$name/.estc-dep" 2>/dev/null || true)" = "$key" ]; then
    echo "$label: ya compilado en $out/$name"
    continue
  fi
  cached="$cache/built/$key"
  if [ ! -f "$cached/.estc-dep" ]; then
    log="$work/$name.log"; : >"$log"
    prefix="$cache/built/$key.tmp.$$"
    rm -rf "${prefix:?}"
    mkdir -p "$prefix"
    echo "$label: descargando y compilando (puede tardar varios minutos)"
    if ! "build_$name" "$prefix" >>"$log" 2>&1; then
      echo "build-runtime-deps: fallo al compilar $label. Ultimas lineas del registro:" >&2
      tail -n 40 "$log" | sed 's/^/    /' >&2
      rm -rf "${prefix:?}"
      exit 1
    fi
    ok=0
    case "$name" in
      zlib) [ -f "$prefix/lib/libz.a" ] && [ -f "$prefix/include/zlib.h" ] && ok=1 ;;
      uuid) [ -f "$prefix/lib/libuuid.a" ] && [ -f "$prefix/include/uuid/uuid.h" ] && ok=1 ;;
      openssl) [ -f "$prefix/lib/libssl.a" ] && [ -f "$prefix/lib/libcrypto.a" ] && ok=1 ;;
      libuv) [ -f "$prefix/lib/libuv.a" ] && [ -f "$prefix/include/uv.h" ] && ok=1 ;;
      curl) [ -f "$prefix/lib/libcurl.a" ] && [ -f "$prefix/include/curl/curl.h" ] && ok=1 ;;
      drogon) [ -f "$prefix/lib/libdrogon.a" ] && [ -f "$prefix/lib/libtrantor.a" ] && [ -f "$prefix/lib/libjsoncpp.a" ] && [ -f "$prefix/include/json/json.h" ] && ok=1 ;;
    esac
    if [ "$ok" -ne 1 ]; then
      echo "build-runtime-deps: $label compilo pero faltan sus librerias en $prefix" >&2
      rm -rf "${prefix:?}"
      exit 1
    fi
    printf '%s\n' "$key" >"$prefix/.estc-dep"
    rm -rf "${cached:?}"
    mv "$prefix" "$cached"
  fi
  rm -rf "${out:?}/${name:?}"
  cp -R "$cached" "$out/$name"
  echo "$label: listo en $out/$name"
done
