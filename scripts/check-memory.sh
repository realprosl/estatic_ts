#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
build_dir="${root_dir}/build/memory-audit"
cxx="${CXX:-g++}"

# Esta regresion no depende de libuv ni Drogon y puede validarse incluso
# cuando faltan los headers de los backends de red.
mkdir -p "${build_dir}"
"${cxx}" \
  -std=c++20 -O1 -g \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" \
  "${root_dir}/runtime/tests/test_http_query.cpp" \
  -pthread -o "${build_dir}/test_http_query_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_http_query_asan"

"${cxx}" \
  -std=c++20 -O1 -g -fno-exceptions -DCPPHTTPLIB_NO_EXCEPTIONS \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" \
  "${root_dir}/runtime/tests/test_http_limits.cpp" \
  -pthread -o "${build_dir}/test_http_limits_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_http_limits_asan"

"${cxx}" \
  -std=c++20 -O1 -g -fno-exceptions -DCPPHTTPLIB_NO_EXCEPTIONS \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" \
  "${root_dir}/runtime/tests/test_http_routing.cpp" \
  -pthread -o "${build_dir}/test_http_routing_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_http_routing_asan"

uv_cflags=()
uv_libs=(-luv)
if [[ -f "${root_dir}/build/libs/libuv/include/uv.h" && -f "${root_dir}/build/libs/libuv/lib/libuv.a" ]]; then
  uv_cflags=(-I"${root_dir}/build/libs/libuv/include")
  uv_libs=("${root_dir}/build/libs/libuv/lib/libuv.a")
  if [[ "$(uname -s)" == "Linux" ]]; then
    uv_libs+=(-ldl -lrt)
  fi
fi

if ! printf '#include <uv.h>\n' | "${cxx}" -x c++ -E "${uv_cflags[@]}" - >/dev/null 2>&1; then
  echo "Falta uv.h. Ejecuta scripts/build-runtime-deps.sh o instala libuv antes de ejecutar esta comprobacion." >&2
  exit 2
fi

mkdir -p "${build_dir}"
"${cxx}" \
  -std=c++20 -O1 -g \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" "${uv_cflags[@]}" \
  "${root_dir}/runtime/libuv/tests/test_wrappers_v29.cpp" \
  "${root_dir}/runtime/runtime_ets_libuv.cpp" \
  "${uv_libs[@]}" -pthread \
  -o "${build_dir}/test_wrappers_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_wrappers_asan"

"${cxx}" \
  -std=c++20 -O1 -g \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" -I"${root_dir}/runtime" "${uv_cflags[@]}" \
  "${root_dir}/runtime/libuv/tests/test_event_loop_lifetime.cpp" \
  "${root_dir}/runtime/runtime_ets_libuv.cpp" \
  "${uv_libs[@]}" -pthread \
  -o "${build_dir}/test_event_loop_lifetime_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_event_loop_lifetime_asan"

"${cxx}" \
  -std=c++20 -O1 -g \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" -I"${root_dir}/runtime" "${uv_cflags[@]}" \
  "${root_dir}/runtime/libuv/tests/test_race_lifetime.cpp" \
  "${root_dir}/runtime/runtime_ets_libuv.cpp" \
  "${uv_libs[@]}" -pthread \
  -o "${build_dir}/test_race_lifetime_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_race_lifetime_asan"

ssl_cflags=()
ssl_libs=(-lssl -lcrypto)
if [[ -f "${root_dir}/build/libs/openssl/include/openssl/ssl.h" ]]; then
  ssl_lib_dir="${root_dir}/build/libs/openssl/lib"
  [[ -f "${root_dir}/build/libs/openssl/lib64/libssl.a" ]] && ssl_lib_dir="${root_dir}/build/libs/openssl/lib64"
  if [[ -f "${ssl_lib_dir}/libssl.a" && -f "${ssl_lib_dir}/libcrypto.a" ]]; then
    ssl_cflags=(-I"${root_dir}/build/libs/openssl/include")
    ssl_libs=("${ssl_lib_dir}/libssl.a" "${ssl_lib_dir}/libcrypto.a")
    if [[ "$(uname -s)" == "Linux" ]]; then
      ssl_libs+=(-ldl)
    fi
  fi
fi

if printf '#include <openssl/ssl.h>\n' | "${cxx}" -x c++ -E "${ssl_cflags[@]}" - >/dev/null 2>&1; then
  "${cxx}" \
    -std=c++20 -O1 -g -fno-exceptions \
    -fsanitize=address,undefined -fno-omit-frame-pointer \
    -I"${root_dir}" -I"${root_dir}/runtime" "${uv_cflags[@]}" "${ssl_cflags[@]}" \
    "${root_dir}/runtime/tests/test_tls_cancel.cpp" \
    "${root_dir}/runtime/runtime_ets_libuv.cpp" \
    "${root_dir}/runtime/runtime_ets_net_libuv.cpp" \
    "${uv_libs[@]}" "${ssl_libs[@]}" -pthread \
    -o "${build_dir}/test_tls_cancel_asan"

  ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
  UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
    "${build_dir}/test_tls_cancel_asan"
fi

"${cxx}" \
  -std=c++20 -O1 -g -fno-exceptions \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" -I"${root_dir}/runtime" \
  "${root_dir}/runtime/tests/test_weak_purge.cpp" \
  -pthread -o "${build_dir}/test_weak_purge_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_weak_purge_asan"

"${cxx}" \
  -std=c++20 -O1 -g -DETS_EXCEPTIONS -DETS_ATOMIC_REFS \
  -fsanitize=address,undefined -fno-omit-frame-pointer \
  -I"${root_dir}" -I"${root_dir}/runtime" "${uv_cflags[@]}" \
  "${root_dir}/runtime/tests/test_worker_unwind.cpp" \
  "${root_dir}/runtime/runtime_ets_libuv.cpp" \
  "${uv_libs[@]}" -pthread -o "${build_dir}/test_worker_unwind_asan"

ASAN_OPTIONS="detect_leaks=1:halt_on_error=1" \
UBSAN_OPTIONS="halt_on_error=1:print_stacktrace=1" \
  "${build_dir}/test_worker_unwind_asan"
