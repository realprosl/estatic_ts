#!/usr/bin/env bash
# Terminal presentation only; commands retain stdout, stderr and exit status.
# Sourced by the installer, the seed builder and the self-hosting build.
# En un terminal con color la etiqueta [ámbito] hace de indicador: un destello
# morado la recorre mientras trabaja y al terminar queda verde (bien) o roja (fallo).
# ETSC_FORCE_COLOR lo pone etsc_spin al lanzar un comando con su stderr redirigido
# (el terminal sigue siendo el de verdad): así los avisos del propio script llevan
# el mismo color, aunque en esa fase ya no se anime (solo se anima con un tty).
etsc_color() {
  [[ ! ${NO_COLOR+x} && ${TERM:-} != dumb && -z ${CI:-} ]] && [[ -t 2 || -n ${ETSC_FORCE_COLOR:-} ]]
}
etsc_duration() {
  local seconds=$1
  if (( seconds < 60 )); then printf '%s s' "$seconds"; else printf '%s min %s s' "$((seconds / 60))" "$((seconds % 60))"; fi
}
etsc_info() {
  if etsc_color; then printf '\033[35m[%s]\033[0m %s\n' "${ETSC_CLI_SCOPE:-compiler}" "$*" >&2;
  else printf '[%s] %s\n' "${ETSC_CLI_SCOPE:-compiler}" "$*" >&2; fi
}
# Etiqueta [ámbito] ya terminada: el color dice cómo acabó (sin marca aparte):
# 32 verde = bien, 33 amarillo = aviso, 31 rojo = fallo.
_etsc_state_tag() { printf '\033[1;%sm[%s]\033[0m' "$1" "${ETSC_CLI_SCOPE:-compiler}"; }
# Etiqueta [ámbito] mientras trabaja: un destello morado que la recorre de
# izquierda a derecha y vuelta (como el Coche Fantástico), con estela detrás.
# Deja el resultado en $_etsc_scan, sin subshell: se repinta ~20 veces por segundo.
# El fotograma $2 mueve el destello media celda; la paleta (256 colores) va del
# lavanda del frente al violeta oscuro de la estela.
_ETSC_SCAN_LEVELS=(183 177 171 135 99 93 57 54)
_etsc_scan_tag() {
  local text="[$1]" frame=$2 n i delta span pos2 dir=1
  n=${#text}; span=$(( (n - 1) * 2 )); pos2=$(( frame % (span * 2) ))
  if (( pos2 > span )); then pos2=$(( span * 2 - pos2 )); dir=-1; fi
  _etsc_scan=''
  for (( i = 0; i < n; i++ )); do
    delta=$(( i * 2 - pos2 ))
    # Por delante del destello el brillo cae rápido; por detrás deja estela.
    if (( delta * dir > 0 )); then delta=$(( delta * 3 )); fi
    if (( delta < 0 )); then delta=$(( -delta )); fi
    if (( delta > 7 )); then delta=7; fi
    if (( delta == 0 )); then _etsc_scan+=$'\033[1m'; else _etsc_scan+=$'\033[22m'; fi
    _etsc_scan+=$'\033[38;5;'"${_ETSC_SCAN_LEVELS[delta]}"m"${text:i:1}"
  done
  _etsc_scan+=$'\033[0m'
}
# Línea de resultado con la etiqueta del ámbito. En un terminal con color la
# etiqueta lo dice todo: verde (✓), amarillo (!) o rojo (✗), sin marca. Sin color
# (tubería, CI, NO_COLOR) no hay forma de distinguirlo, así que la marca se queda.
_etsc_mark() {
  local marker=$1 color=$2; shift 2
  if etsc_color; then printf '%s %s\n' "$(_etsc_state_tag "$color")" "$*" >&2;
  else printf '[%s] %s %s\n' "${ETSC_CLI_SCOPE:-compiler}" "$marker" "$*" >&2; fi
}
etsc_ok() { _etsc_mark '✓' 32 "$*"; }
etsc_warn() { _etsc_mark '!' 33 "$*"; }
etsc_error() { _etsc_mark '✗' 31 "$*"; }
# Fase larga sin envolver en una función (así `set -e` sigue valiendo dentro):
#   etsc_begin "Publicando"; ...; etsc_done "Publicado (detalle)"
# etsc_begin escribe "[ámbito] > etiqueta" y etsc_done la línea verde (✓ sin color) con la
# duración. Para un solo comando es mejor etsc_spin, que anima la etiqueta mientras trabaja.
etsc_begin() { _etsc_phase_started=$SECONDS; etsc_info "> $*"; }
etsc_done() { etsc_ok "$* ($(etsc_duration "$((SECONDS-${_etsc_phase_started:-$SECONDS}))"))"; }
_etsc_command() {
  local spin=$1 label=$2
  shift 2
  local started=$SECONDS status=0 scope=${ETSC_CLI_SCOPE:-compiler}
  if [[ -n ${ETSC_LOG_FILE:-} ]]; then : > "$ETSC_LOG_FILE"; fi
  if [[ $spin == 1 ]] && etsc_color && [[ -t 2 ]]; then
    local etsc_pid reader fifo_dir frame=0 monitor=0 columns=80
    if [[ ${COLUMNS:-80} =~ ^[0-9]{1,4}$ ]]; then columns=${COLUMNS:-80}; fi
    local old_int old_term
    old_int=$(trap -p INT); old_term=$(trap -p TERM)
    # Forward complete diagnostic lines while the active row is redrawn.
    fifo_dir=$(mktemp -d "${TMPDIR:-/tmp}/etsc-cli.XXXXXX") || return 1
    mkfifo "$fifo_dir/errors" || { rmdir "$fifo_dir"; return 1; }
    while IFS= read -r line || [[ -n $line ]]; do
      if [[ -n ${ETSC_LOG_FILE:-} ]]; then
        # El log es texto: sin los colores de los helpers de un script hijo.
        if [[ $line == *$'\033'* ]]; then printf '%s\n' "$line" | sed $'s/\033\\[[0-9;]*m//g' >> "$ETSC_LOG_FILE"; else printf '%s\n' "$line" >> "$ETSC_LOG_FILE"; fi
      fi
      printf '\r\033[2K%s\n' "$line" >&2
    done < "$fifo_dir/errors" &
    reader=$!
    # Give the command its own process group so cancelling a long bootstrap
    # also terminates compiler children and parallel analysis workers.
    [[ $- != *m* ]] || monitor=1
    set -m
    ETSC_FORCE_COLOR=1 "$@" 2> "$fifo_dir/errors" &
    etsc_pid=$!
    (( monitor != 0 )) || set +m
    trap 'kill -TERM -- "-$etsc_pid" 2>/dev/null || true; wait "$etsc_pid" 2>/dev/null || true; wait "$reader" 2>/dev/null || true; rm -f "$fifo_dir/errors"; rmdir "$fifo_dir"; printf "\r\033[2K\033[0m" >&2; exit 130' INT
    trap 'kill -TERM -- "-$etsc_pid" 2>/dev/null || true; wait "$etsc_pid" 2>/dev/null || true; wait "$reader" 2>/dev/null || true; rm -f "$fifo_dir/errors"; rmdir "$fifo_dir"; printf "\r\033[2K\033[0m" >&2; exit 143' TERM
    while kill -0 "$etsc_pid" 2>/dev/null; do
      local elapsed text="$label" available left right
      elapsed=$(etsc_duration "$((SECONDS-started))")
      available=$((columns-${#scope}-${#elapsed}-8))
      if (( available < 1 )); then available=1; fi
      if (( ${#text} > available )); then left=$(((available-1)/2)); right=$((available-1-left)); text="${text:0:left}…${text:${#text}-right:right}"; fi
      _etsc_scan_tag "$scope" "$frame"
      printf '\r\033[2K%s %s\033[2m · %s\033[0m' "$_etsc_scan" "$text" "$elapsed" >&2
      frame=$((frame+1)); sleep 0.05
    done
    wait "$etsc_pid" || status=$?
    wait "$reader" || true
    rm -f "$fifo_dir/errors"; rmdir "$fifo_dir"
    printf '\r\033[2K' >&2
    trap - INT TERM
    [[ -z $old_int ]] || eval "$old_int"
    [[ -z $old_term ]] || eval "$old_term"
  else
    etsc_info "> $label"
    if [[ -n ${ETSC_LOG_FILE:-} ]]; then
      local log_dir log_reader
      log_dir=$(mktemp -d "${TMPDIR:-/tmp}/etsc-cli.XXXXXX") || return 1
      mkfifo "$log_dir/errors" || { rmdir "$log_dir"; return 1; }
      tee "$ETSC_LOG_FILE" < "$log_dir/errors" >&2 &
      log_reader=$!
      "$@" 2> "$log_dir/errors" || status=$?
      wait "$log_reader" || true
      rm -f "$log_dir/errors"; rmdir "$log_dir"
    else "$@" || status=$?; fi
  fi
  local marker='✓' color=32
  if (( status != 0 )); then marker='✗'; color=31; fi
  if etsc_color; then printf '%s %s (%s)\n' "$(_etsc_state_tag "$color")" "$label" "$(etsc_duration "$((SECONDS-started))")" >&2
  else printf '[%s] %s %s (%s)\n' "${ETSC_CLI_SCOPE:-compiler}" "$marker" "$label" "$(etsc_duration "$((SECONDS-started))")" >&2; fi
  return "$status"
}
etsc_spin() { _etsc_command 1 "$@"; }
etsc_step() { _etsc_command 0 "$@"; }
