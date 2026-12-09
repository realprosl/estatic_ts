#!/usr/bin/env bash
# Mascota de etsc ("Etsi") dibujada con ANSI para el instalador. Solo se anima en un terminal
# interactivo (stderr es un tty, sin NO_COLOR ni CI, TERM distinto de dumb); ETSC_NO_MASCOT=1 la apaga.
# Es solo presentacion: no cambia ni la salida ni el estado de salida de nada.
etsc_mascot_enabled() {
  [[ -t 2 && ! ${NO_COLOR+x} && ${TERM:-} != dumb && -z ${CI:-} && -z ${ETSC_NO_MASCOT:-} ]]
}
# etsc_mascot_lines OJOS BRAZO_ARRIBA(1|0) CHISPA(1|0) TITULO MENSAJE
etsc_mascot_lines() {
  local eyes=$1 raised=$2 spark=$3 title=$4 message=$5 e=$'\033' arm=' ' down='' antenna
  if [[ $spark == 1 ]]; then antenna="${e}[33;1m✦${e}[0m"; else antenna="${e}[35m✦${e}[0m"; fi
  if [[ $raised == 1 ]]; then arm="${e}[36m╱${e}[0m"; else down="${e}[36m╲${e}[0m"; fi
  [[ -n $down ]] || down=' '
  printf '%s\n' "      $antenna"
  printf '%s\n' "   ${e}[36m╭───────╮${e}[0m"
  printf '%s\n' "   ${e}[36m│${e}[0m  ${e}[97;1m${eyes}${e}[0m  ${e}[36m│${e}[0m${arm}  ${e}[1m${title}${e}[0m"
  printf '%s\n' "   ${e}[36m╰─┬───┬─╯${e}[0m${down}  ${message}"
  printf '%s\n' "     ${e}[36m┴${e}[0m   ${e}[36m┴${e}[0m"
}
# Saluda ~1 s (parpadea y mueve el brazo) y se queda contenta con el mensaje.
etsc_mascot_intro() {
  etsc_mascot_enabled || return 0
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
