#!/usr/bin/env bash
# Roda o Maestro com os padrões do projeto (aparelho e appId).
#   maestro.sh test .maestro/smoke.yaml   # um fluxo
#   maestro.sh test .maestro/             # todos
#   maestro.sh mcp                        # servidor MCP (usado pelo .mcp.json)
# Com o `maestro` no PATH (Linux/macOS), chama direto. No WSL sem ele, chama o
# maestro.bat do Windows por um .bat temporário (o cmd.exe não aceita as aspas
# vindas do WSL) e converte os caminhos de arquivo para o formato Windows.
# Sobrescreva por variável: MAESTRO_WIN_DIR, JAVA_HOME_WIN, ADB_DEVICE, PAODURO_PACKAGE.
set -euo pipefail

: "${ADB_DEVICE:=emulator-5554}"
: "${PAODURO_PACKAGE:=com.lucasteixeira.budgetcontrol}"

sub="${1:-}"
[ -n "$sub" ] || { echo "uso: maestro.sh <test|mcp|...> [args]" >&2; exit 2; }
shift
extra=()
[ "$sub" = "test" ] && extra=(-e "APP_ID=$PAODURO_PACKAGE")

if command -v maestro >/dev/null 2>&1; then
  exec maestro --device "$ADB_DEVICE" "$sub" "${extra[@]}" "$@"
fi

command -v cmd.exe >/dev/null 2>&1 || {
  echo "Maestro não encontrado. Instale: https://docs.maestro.dev/getting-started/installing-maestro" >&2
  exit 127
}

WIN_PROFILE="${WIN_PROFILE:-$(cmd.exe /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')}"
: "${MAESTRO_WIN_DIR:=$WIN_PROFILE\\maestro-cli\\maestro}"
: "${JAVA_HOME_WIN:=C:\\Program Files\\Java\\jdk-21}"
WIN_TEMP="$(wslpath -u "$WIN_PROFILE")/AppData/Local/Temp"

# Caminhos existentes viram caminhos Windows (\\wsl.localhost\...)
args=()
for a in "$@"; do
  if [ -e "$a" ]; then args+=("$(wslpath -w "$(realpath "$a")")"); else args+=("$a"); fi
done

bat="$WIN_TEMP/pd-maestro-$$.bat"
trap 'rm -f "$bat"' EXIT
{
  printf '@echo off\r\nchcp 65001 >nul\r\n'
  printf 'set "JAVA_HOME=%s"\r\n' "$JAVA_HOME_WIN"
  printf 'set "JAVA_OPTS=-Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8"\r\n'
  printf 'call "%s\\bin\\maestro.bat" --device %s %s' "$MAESTRO_WIN_DIR" "$ADB_DEVICE" "$sub"
  for a in "${extra[@]}" "${args[@]}"; do printf ' "%s"' "$a"; done
  printf '\r\n'
} > "$bat"
cd "$WIN_TEMP"
cmd.exe /c "$(basename "$bat")"
