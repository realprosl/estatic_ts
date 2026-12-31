#!/usr/bin/env bash
# Pone cada submódulo del compilador en el main de su repo, si lo único que los separa es
# la versión (package.json) o documentación: cada repo añade su commit de versión después
# de fusionar, y sin esto el puntero de estatic_ts se queda siempre uno por detrás.
# Si hay cambios de código no lo toca: eso necesita una PR con su CI.
#   scripts/align-submodules.sh          prepara los punteros (git add)
#   scripts/align-submodules.sh --check  solo informa; sale con 1 si alguno no está en su main
set -euo pipefail
cd "$(dirname "$0")/.."
check=0; [[ ${1:-} == --check ]] && check=1
behind=0
while read -r path; do
  pinned="$(git ls-tree HEAD "$path" | awk '{print $3}')"
  git -C "$path" fetch -q --depth 50 origin main
  main="$(git -C "$path" rev-parse FETCH_HEAD)"
  if [[ $pinned == "$main" ]]; then echo "$path: alineado (${main:0:8})"; continue; fi
  git -C "$path" cat-file -e "$pinned^{commit}" 2>/dev/null || git -C "$path" fetch -q --depth 1 origin "$pinned"
  if ! git -C "$path" merge-base --is-ancestor "$pinned" "$main" 2>/dev/null; then
    echo "$path: main no es descendiente de ${pinned:0:8}; necesita revisión manual"
    behind=1
    continue
  fi
  code="$(git -C "$path" diff --name-only "$pinned" "$main" | grep -vE '^(package\.json|LICENSE|.*\.md|\.github/.*)$' || true)"
  if [[ -n $code ]]; then echo "$path: main tiene código que no está en ${pinned:0:8}; necesita una PR"; behind=1; continue; fi
  if ((check)); then echo "$path: atrasado solo en la versión (${pinned:0:8} → ${main:0:8})"; behind=1; continue; fi
  git -C "$path" checkout -q "$main"; git add "$path"; echo "$path: ${pinned:0:8} → ${main:0:8}"
done < <(git config -f .gitmodules --get-regexp '\.path$' | awk '{print $2}')
if ((check)); then exit "$behind"; fi
