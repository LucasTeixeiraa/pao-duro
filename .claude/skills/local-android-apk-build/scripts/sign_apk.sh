#!/usr/bin/env bash
# Assina o app-release.apk de C:\pd com a keystore do EAS e entrega em Downloads.
# Uso (no WSL): bash sign_apk.sh <rotulo>   ->  Downloads\paoduro-<rotulo>.apk
#
# Tudo roda numa única execução de shell com `trap`: keystore, senhas e o
# credentials.json são apagados ao sair, com sucesso OU erro (inclusive Ctrl+C).
set -euo pipefail

LABEL="${1:?uso: sign_apk.sh <rotulo> (ex.: feat-casal-regras-fechamento)}"
HERE="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=env.sh
source "$HERE/env.sh"
SIGN="$WIN_TEMP/paoduro-sign"                       # fora do Git, apagada no fim
PD="/mnt/c/pd"
APK_IN='C:\pd\android\app\build\outputs\apk\release\app-release.apk'
BT='C:\asdk\build-tools\36.0.0'
OUT="$WIN_DOWNLOADS/paoduro-${LABEL}.apk"
EXPECTED_ALIAS="$PAODURO_KEY_ALIAS"
EXPECTED_SHA256="$PAODURO_CERT_SHA256"

cleanup() {
  rm -rf "$SIGN" "$PD/credentials" "$PD/credentials.json"
  if [ -e "$SIGN" ] || [ -e "$PD/credentials.json" ] || [ -e "$PD/credentials" ]; then
    echo "!! FALHA NA LIMPEZA: apague à mão $SIGN e $PD/credentials*" >&2
  else
    echo "limpeza: keystore, senhas e credentials.json apagados"
  fi
}
trap cleanup EXIT INT TERM

[ -f "$PD/android/app/build/outputs/apk/release/app-release.apk" ] || { echo "app-release.apk não encontrado; rode o build antes" >&2; exit 1; }
[ -d /mnt/c/asdk/build-tools/36.0.0 ] || { echo "C:\\asdk ausente; crie o junction (passo 1)" >&2; exit 1; }
rm -rf "$SIGN"; mkdir -p "$SIGN"

# 1) Download (a saída passa por um 2º filtro; grep -v sem linhas não derruba o pipefail)
python3 -I "$HERE/eas_credentials.py" "$PD" 2>&1 | { grep -viE "password|secret|senha" || true; } | tail -15
[ -f "$PD/credentials.json" ] && [ -f "$PD/credentials/android/keystore.jks" ] || { echo "download da keystore falhou" >&2; exit 1; }

# 2) Tira a keystore do clone e grava as senhas em arquivos (nunca em variáveis/argv/log)
mv "$PD/credentials/android/keystore.jks" "$SIGN/keystore.jks"
python3 -I - "$PD/credentials.json" "$SIGN" "$EXPECTED_ALIAS" <<'EOF'
import json, os, sys
src, d, expected = sys.argv[1:4]
k = json.load(open(src))["android"]["keystore"]
for name, key in (("ks.pass", "keystorePassword"), ("key.pass", "keyPassword"), ("alias", "keyAlias")):
    with open(os.path.join(d, name), "w") as f:
        f.write(k[key])
print("alias confere:", k["keyAlias"] == expected)
sys.exit(0 if k["keyAlias"] == expected else 3)
EOF
rm -rf "$PD/credentials" "$PD/credentials.json"

# 3) Assina (senhas via file:) e imprime o certificado
ALIAS="$(cat "$SIGN/alias")"
printf '@echo off\r\nset "JAVA_HOME=C:\\Program Files\\Java\\jdk-21"\r\nset "PATH=%%JAVA_HOME%%\\bin;%%PATH%%"\r\ncd /d "%%USERPROFILE%%\\AppData\\Local\\Temp\\paoduro-sign"\r\ncall %s\\apksigner.bat sign --ks keystore.jks --ks-key-alias %s --ks-pass file:ks.pass --key-pass file:key.pass --out signed.apk %s\r\nif errorlevel 1 exit /b 1\r\ncall %s\\apksigner.bat verify --print-certs signed.apk\r\n' \
  "$BT" "$ALIAS" "$APK_IN" "$BT" > "$SIGN/sign.bat"
CERTS="$(cd "$SIGN" && cmd.exe /c sign.bat 2>&1 | grep -viE "password|senha" || true)"
echo "$CERTS" | grep -iE "Signer #1 certificate (DN|SHA-256)" || true
[ -f "$SIGN/signed.apk" ] || { echo "assinatura falhou" >&2; echo "$CERTS" | tail -5 >&2; exit 1; }

# 4) O certificado TEM de ser o do EAS (senão o APK não instala por cima no celular)
echo "$CERTS" | grep -qi "SHA-256 digest: $EXPECTED_SHA256" || { echo "SHA-256 do certificado não confere com o do EAS" >&2; exit 1; }
echo "certificado confere com o EAS (${EXPECTED_SHA256:0:8}…${EXPECTED_SHA256: -6})"

# 5) Entrega
cp "$SIGN/signed.apk" "$OUT"
echo "APK: $(wslpath -w "$OUT")"
echo "tamanho: $(stat -c %s "$OUT") bytes"
echo "sha256: $(sha256sum "$OUT" | cut -d' ' -f1)"
