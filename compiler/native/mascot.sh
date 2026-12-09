#!/usr/bin/env bash
# Mascota de etsc ("Etsi") dibujada con ANSI para el instalador. Solo se anima en un terminal
# interactivo (stderr es un tty, sin NO_COLOR ni CI, TERM distinto de dumb); ETSC_NO_MASCOT=1 la apaga.
# Es solo presentacion: no cambia ni la salida ni el estado de salida de nada.
etsc_mascot_enabled() {
  [[ -t 2 && ! ${NO_COLOR+x} && ${TERM:-} != dumb && -z ${CI:-} && -z ${ETSC_NO_MASCOT:-} ]]
}
# El dibujo vive en messages/mascot.txt (lo comparten el instalador y etsc); aqui se rellena.
# etsc_mascot_lines OJOS BRAZO_ARRIBA(1|0) CHISPA(1|0) TITULO MENSAJE
etsc_mascot_lines() {
  local eyes=$1 raised=$2 spark=$3 title=$4 message=$5 e=$'\033' arm=' ' down=' ' antenna line
  local file="${ETSC_MASCOT_FILE:-${_here:-${repo_dir:-.}}/messages/mascot.txt}"
  [[ -f $file ]] || return 0
  if [[ $spark == 1 ]]; then antenna="${e}[33;1m✦${e}[36m"; else antenna="${e}[35m✦${e}[36m"; fi
  if [[ $raised == 1 ]]; then arm='╱'; else down='╲'; fi
  while IFS= read -r line || [[ -n $line ]]; do
    line=${line//\{antenna\}/$antenna}; line=${line//\{eyes\}/${e}[97;1m${eyes}${e}[36m}
    line=${line//\{arm\}/$arm}; line=${line//\{down\}/$down}
    line=${line//\{title\}/${e}[0;1m${title}${e}[0m}; line=${line//\{message\}/${e}[0m${message}}
    printf '%s\n' "${e}[36m${line}${e}[0m"
  done < "$file"
}
# Saluda ~1 s (parpadea y mueve el brazo) y se queda contenta con el mensaje.
etsc_mascot_intro() {
  etsc_mascot_enabled || return 0
  [[ -f ${ETSC_MASCOT_FILE:-${_here:-${repo_dir:-.}}/messages/mascot.txt} ]] || return 0
  local title=$1 message=$2 k eyes=('•ᴗ•' '•ᴗ•' '-ᴗ-' '•ᴗ•' '•ᴗ•' '-ᴗ-' '^ᴗ^') e=$'\033'
  printf '%s[?25l' "$e" >&2
  etsc_mascot_lines "${eyes[0]}" 1 1 "$title" "" >&2
  for k in 1 2 3 4 5 6; do
    sleep 0.13
    printf '%s[5A' "$e" >&2
    etsc_mascot_lines "${eyes[$k]}" $((k % 2)) $(((k + 1) % 2)) "$title" "$([[ $k == 6 ]] && printf '%s' "$message")" | sed "s/^/${e}[2K/" >&2
  done
  printf '%s[?25h' "$e" >&2
}
# Version estatica (sin pausas) para el final de la instalacion.
etsc_mascot_done() {
  etsc_mascot_enabled || return 0
  etsc_mascot_lines '^ᴗ^' 1 1 "$1" "$2" >&2
}
