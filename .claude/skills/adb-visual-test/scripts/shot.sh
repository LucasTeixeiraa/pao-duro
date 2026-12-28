#!/usr/bin/env bash
# shot.sh <nome>...  -> captura a tela agora; com mais de um nome já capturado, monta lado a lado
#   OUT=<pasta fora do repositório> shot.sh inicio
#   OUT=... shot.sh -m montagem inicio extrato carteira
set -euo pipefail
: "${OUT:?defina OUT com uma pasta fora do repositório (scratchpad da sessão)}"
: "${ADB_DEVICE:=emulator-5554}"
mkdir -p "$OUT"
if [ "${1:-}" = "-m" ]; then
  shift; name="$1"; shift
  python3 - "$OUT" "$name" "$@" <<'P'
import sys
from PIL import Image
out, name, *shots = sys.argv[1:]
ims = [Image.open(f'{out}/{s}.png').convert('RGB').resize((480, 1067)) for s in shots]
sheet = Image.new('RGB', (490 * len(ims) - 10, 1067), (90, 90, 90))
for i, im in enumerate(ims): sheet.paste(im, (490 * i, 0))
sheet.save(f'{out}/{name}.jpg', quality=82); print(f'{out}/{name}.jpg')
P
else
  adb -s "$ADB_DEVICE" exec-out screencap -p > "$OUT/$1.png"; echo "$OUT/$1.png"
fi
