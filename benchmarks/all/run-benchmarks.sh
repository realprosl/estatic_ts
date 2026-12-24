#!/usr/bin/env bash
# Mide los programas de esta carpeta frente a C++. Opciones: ../compare.py --help
set -euo pipefail
cd "$(dirname "$0")"
exec python3 ../compare.py . "$@"
