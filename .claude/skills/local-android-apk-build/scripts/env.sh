# Configuração da máquina para o build local (WSL + Windows). Use com:
#   source .claude/skills/local-android-apk-build/scripts/env.sh
# Tudo pode ser sobrescrito por variável de ambiente antes do `source`.

# Perfil do Windows (ex.: C:\Users\Fulano) e o mesmo caminho visto do WSL
: "${WIN_PROFILE:=$(cmd.exe /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')}"
: "${WIN_HOME:=$(wslpath -u "$WIN_PROFILE")}"
: "${WIN_TEMP:=$WIN_HOME/AppData/Local/Temp}"
: "${WIN_DOWNLOADS:=$WIN_HOME/Downloads}"
# Android SDK real (o build usa o junction curto C:\asdk apontando para ele)
: "${SDK_WIN:=$WIN_PROFILE\\AppData\\Local\\Android\\Sdk}"
# eas-cli instalado numa pasta do Windows (npm i eas-cli em %TEMP%\eas-cli-tmp)
: "${EAS_CLI_RUN:=$WIN_PROFILE\\AppData\\Local\\Temp\\eas-cli-tmp\\node_modules\\eas-cli\\bin\\run}"
# Certificado esperado da keystore do SEU projeto EAS (`eas credentials -p android`
# mostra os dois). Os padrões são os do projeto original: troque pelos seus.
: "${PAODURO_KEY_ALIAS:=f0feae556fa5f33e7e331df657c5920a}"
: "${PAODURO_CERT_SHA256:=1d60ea5995447f7b44ec018e4b4150fa338090dae376a191e92bda7bbb830085}"
# Pacote Android (app.json › android.package) e emulador alvo
: "${PAODURO_PACKAGE:=com.lucasteixeira.budgetcontrol}"
: "${ADB_DEVICE:=emulator-5554}"

export WIN_PROFILE WIN_HOME WIN_TEMP WIN_DOWNLOADS SDK_WIN EAS_CLI_RUN \
  PAODURO_KEY_ALIAS PAODURO_CERT_SHA256 PAODURO_PACKAGE ADB_DEVICE
