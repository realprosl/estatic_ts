#!/usr/bin/env bash
# V30.52: Test runner para los proyectos de test/strong/.
# Compila cada proyecto con etsc, lo compila con g++, lo ejecuta y
# compara el output con el esperado.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT_DIR"

if [[ -n "${ETSC:-}" ]]; then
  ETS="$ETSC"
elif [[ -n "${ESTATIC_NATIVE_BUILD:-}" ]]; then
  ETS="$ESTATIC_NATIVE_BUILD"
elif [[ -x "$ROOT_DIR/build/etsc" ]]; then
  ETS="$ROOT_DIR/build/etsc"
elif command -v etsc >/dev/null 2>&1; then
  ETS="$(command -v etsc)"
else
  echo "error: no se encontró etsc (define ETSC o ESTATIC_NATIVE_BUILD)" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ets-strong-XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

PASS=0
FAIL=0

# test_strong <project_dir> <expected_output>
test_strong() {
  local dir="$1"
  local expected="$2"
  echo "--- test/strong/$dir ---"
  local out_dir="$TMP_DIR/$dir"
  mkdir -p "$out_dir"
  local actual=""
  set +e
  ESTC_ROOT="$ROOT_DIR" "$ETS" "$ROOT_DIR/test/strong/$dir/main.ts" \
    --build --no-progress \
    -o "$out_dir/main.cpp" \
    --binary "$out_dir/test_app" > "$out_dir/etsc_out.txt" 2>&1
  if [[ $? -ne 0 ]]; then
    echo "etsc failed:"
    cat "$out_dir/etsc_out.txt"
    FAIL=$((FAIL + 1))
    set -e
    return 0
  fi
  actual="$("$out_dir/test_app" 2>&1)"
  if [[ $? -ne 0 ]]; then
    echo "run failed:"
    echo "$actual"
    FAIL=$((FAIL + 1))
    set -e
    return 0
  fi
  set -e
  if [[ "$actual" == "$expected" ]]; then
    echo "PASS: $dir"
    PASS=$((PASS + 1))
  else
    echo "FAIL: $dir"
    echo "Expected:"
    echo "$expected" | sed 's/^/  /'
    echo "Actual:"
    echo "$actual" | sed 's/^/  /'
    FAIL=$((FAIL + 1))
  fi
}

# app_basic: cross-module @comptime + comptime()
test_strong "app_basic" "factorial(5) =
120
fib(10) =
89
isPrime(17) = true
isPrime(24) = false
gcd(48, 18) =
6
pow(2, 10) =
1024
comptime(6*7) =
42"

# app_generated: cross-module @cppgen + @etsgen
test_strong "app_generated" "0
1
2
hello from cppgen
done"

# app_collections: cross-module con arrays, strings, comptime()
test_strong "app_collections" "joined:
hola, mundo, foo, bar
sum:
150
count > 25:
3
comptime sum:
15"

# app_string_ops: V30.55 builtins de string + as cast + arr[i]=x
test_strong "app_string_ops" "h
6
world
4
100
300
foo"

echo ""
echo "=== test/strong summary ==="
echo "PASS: $PASS"
echo "FAIL: $FAIL"
exit $FAIL
