#!/bin/sh
# Deja en .estatic-build/lib<nombre>.a la librería que enlaza una binding: la que compila
# install.sh (build/libs) o, con --system-deps o en un clon, la del sistema.
# Uso (desde la carpeta de la binding): sh ../library.sh <nombre> <carpeta en build/libs>
set -eu
built="../../../build/libs/$2/lib/lib$1.a"
output=".estatic-build/lib$1.a"
mkdir -p .estatic-build
rm -f "$output"
if [ -f "$built" ]; then ln -s "../$built" "$output"; exit 0; fi
# La del sistema se pide como la pide etsc (-l<nombre>). Enlazar aquí la estática y allí la
# dinámica metería dos libcrypto en el programa, y falla al usar TLS.
if [ "$(uname -s)" != Darwin ]; then printf 'INPUT(-l%s)\n' "$1" >"$output"; exit 0; fi
system="$(${CC:-cc} -print-file-name="lib$1.a")"
[ -f "$system" ] || { echo "falta lib$1: ejecuta install.sh sin --system-deps" >&2; exit 1; }
ln -s "$system" "$output"
