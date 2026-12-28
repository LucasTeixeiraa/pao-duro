---
name: local-android-apk-build
description: Gera no Windows (a partir do WSL) um APK release do Pão Duro assinado com a keystore do EAS, sem gastar cota de build do EAS, e instala por cima no emulator-5554. Use quando o usuário pedir APK local, build sem EAS, ou quando a cota do EAS acabar. Modos keep-cache (sprint) e clean (encerramento).
---

# Build Android local assinado (sem cota do EAS)

> **Configure para a sua máquina:** os caminhos (perfil do Windows, SDK, eas-cli), o certificado esperado da keystore do EAS e o pacote Android vêm de `scripts/env.sh`. Sobrescreva por variável de ambiente (`PAODURO_CERT_SHA256`, `PAODURO_KEY_ALIAS`, `PAODURO_PACKAGE`, `ADB_DEVICE`…) ou edite os padrões. Os valores de certificado abaixo são os do projeto original.

Pipeline validado em 2026-11-25 (PR #2, APK `paoduro-pr2-local.apk`). O APK sai com o **mesmo certificado dos builds EAS**, então instala por cima no celular sem perder dados.

**Modo:** pergunte só se o usuário não disser.
- **`keep-cache`**: o padrão durante um PR. Mantém `C:\pd`, `C:\asdk` e `android/`, e um rebuild incremental leva cerca de 1 minuto.
- **`clean`**: no último APK do PR. Ao final desfaz tudo (passo 6).

Nos dois modos, keystore e senhas são apagadas na hora: o passo 4 roda tudo num único shell com `trap`.

## 0. Pré-condições (conferir, não instalar às cegas)

| Item | Onde |
|---|---|
| Node do Windows | `/mnt/c/Program Files/nodejs/node.exe` (não há Node no WSL) |
| JDK 21 | `C:\Program Files\Java\jdk-21` |
| Android SDK | `$SDK_WIN` (padrão `%USERPROFILE%\AppData\Local\Android\Sdk`; NDK, CMake 3.22.1, build-tools 36.0.0) |
| eas-cli logado | `$EAS_CLI_RUN` (padrão `%USERPROFILE%\AppData\Local\Temp\eas-cli-tmp\node_modules\eas-cli\bin\run`) |
| `pexpect` no python3 do WSL | `python3 -I -c "import pexpect"` |
| adb | `/usr/local/bin/adb`, que é o `adb.exe` do Windows: caminhos de `install` em formato Windows |

Por que caminhos curtos:
- O Windows tem limite de 260 caracteres por caminho. O ninja 1.10.2 que vem com o CMake do SDK **não respeita** `LongPathsEnabled=1` e falha com `ninja: error: mkdir(...CMakeFiles/...): No such file or directory`.
- O caminho do SDK pode ter espaço (o nome do usuário do Windows), o que quebra o NDK/CMake.
- Baixar um ninja mais novo do GitHub foi bloqueado. A solução validada combina três coisas:
  - clone em `C:\pd`;
  - junction `C:\asdk`;
  - `-DCMAKE_OBJECT_PATH_MAX=250`, que faz o CMake trocar por hash os caminhos de objeto longos.

## 1. Preparar `C:\pd` e `C:\asdk` (pular o que já existir no modo keep-cache)

```bash
source .claude/skills/local-android-apk-build/scripts/env.sh; W="$WIN_TEMP"; BR=<branch>
# Clone: reaproveita o de Temp\paoduro-build (rename no mesmo volume, instantâneo)
[ -d /mnt/c/pd ] || { [ -d "$W/paoduro-build" ] && mv "$W/paoduro-build" /mnt/c/pd || git clone -q "$(git rev-parse --show-toplevel)" /mnt/c/pd; }
# origin = repo do WSL: commits locais da branch entram sem push no GitHub
cd /mnt/c/pd && git fetch -q origin && git checkout -q -B "$BR" "origin/$BR" && git status --short
```

- **Se o `package-lock.json` mudou:** rode `cmd.exe /c "cd /d C:\pd && npm ci"`. O npm do Windows funciona em `C:\pd`, nunca no caminho UNC do WSL.
- **Junction:** crie sempre via `.bat`, porque `cmd.exe /c mklink` inline gerou um alvo quebrado. Ele aponta para o SDK sem copiar nada.

```bash
source .claude/skills/local-android-apk-build/scripts/env.sh; W="$WIN_TEMP"
printf '@echo off\r\nif not exist C:\\asdk mklink /J C:\\asdk "%s"\r\n' "$SDK_WIN" > "$W/pd-junc.bat"
(cd "$W" && cmd.exe /c pd-junc.bat); rm -f "$W/pd-junc.bat"; ls /mnt/c/asdk/build-tools
```

### Projeto nativo (`android/`, ignorado pelo Git)

Rode o prebuild quando:
- `android/` não existir;
- `app.json`, `plugins/` ou dependências nativas tiverem mudado.

Ele **recria** `android/`, então os dois ajustes abaixo têm de ser reaplicados depois.

```bash
cd /mnt/c/pd && NODE="/mnt/c/Program Files/nodejs/node.exe"
CI=1 "$NODE" node_modules/expo/bin/cli prebuild --platform android --no-install --clean | tail -5
git checkout -- package.json          # o prebuild acrescenta scripts; não importa para o build
printf 'sdk.dir=C\\:\\\\asdk\n' > android/local.properties
python3 - <<'EOF'
p='android/app/build.gradle'; s=open(p).read()
if 'CMAKE_OBJECT_PATH_MAX' not in s:
    a='versionName "'; i=s.index(a); j=s.index('\n', s.index('buildConfigField', i))
    s=s[:j+1]+'        // Build local no Windows: caminhos de objeto longos viram hash (limite de 260)\n        externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=250" } }\n'+s[j+1:]
    open(p,'w').write(s)
EOF
grep -n "OBJECT_PATH_MAX" android/app/build.gradle
```

O valor validado é **250**. Esse trecho tem de ficar dentro de `defaultConfig`, logo após o `buildConfigField`.

**Mudou o caminho do clone ou do SDK?** Os caches do CMake guardam caminhos absolutos. Apague-os antes do build:

```bash
rm -rf android/app/.cxx; find node_modules -maxdepth 4 -type d -path "*/android/.cxx" -prune -exec rm -rf {} +
```

## 2. Build release (Gradle)

```bash
printf '@echo off\r\nset "JAVA_HOME=C:\\Program Files\\Java\\jdk-21"\r\nset "ANDROID_HOME=C:\\asdk"\r\nset "NODE_ENV=production"\r\ncd /d "C:\\pd\\android"\r\ncall gradlew.bat assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,x86_64\r\n' > /mnt/c/pd/android/build-local.bat
LOG=<scratchpad da sessão>/gradle.log   # nunca dentro do repositório
cd /mnt/c/pd/android && cmd.exe /c build-local.bat > "$LOG" 2>&1; echo "EXIT $?" >> "$LOG"; tail -4 "$LOG"
```

- Use `run_in_background`. Um build incremental leva cerca de 1 min; um build com o C++ do zero, cerca de 3–4 min.
- A arquitetura `arm64-v8a` é para o celular e `x86_64` para o emulador.
- **Sucesso:** `BUILD SUCCESSFUL` no log.
- **Bundle novo:** o Hermes gera bytecode, então não dá para dar grep no conteúdo. Compare a hora de `android/app/build/generated/assets/react/release/index.android.bundle` com a hora atual.
- O `app-release.apk` sai assinado com a chave **debug** do template. O passo 4 o reassina com a chave do EAS.
- **versionCode:** vem do `app.json` (5 na v3.0.0), porque o EAS usa `appVersionSource: remote`. Se o aparelho tiver um build EAS com versionCode maior, o `install -r` falha com `INSTALL_FAILED_VERSION_DOWNGRADE`. Nesse caso, suba o `versionCode` em `android/app/build.gradle`, que é ignorado pelo Git, e não no `app.json`.

## 3. Protocolo de segurança da assinatura (obrigatório)

- A keystore só existe em `%USERPROFILE%\AppData\Local\Temp\paoduro-sign`, fora de qualquer repositório. O `credentials.json` baixado no clone sai de lá na hora.
- **Nunca** use `cat`, `echo` ou print de senha, `credentials.json`, `ks.pass` ou `key.pass`:
  - toda saída do eas-cli e do apksigner passa por `grep -viE "password|secret|senha"`;
  - as senhas vão para o apksigner por `file:`, nunca por argumento ou variável.
- Nada do processo é gravado em arquivo versionado. `credentials.json`, `*.jks` e `*.keystore` estão no `.gitignore` como defesa em profundidade, mas isso não substitui a limpeza: o arquivo ainda assim tem de ser apagado.
- O certificado assinado tem de ter SHA-256 `1d60ea5995447f7b44ec018e4b4150fa338090dae376a191e92bda7bbb830085` (`1d60ea59…830085`) e alias `f0feae556fa5f33e7e331df657c5920a`. Se não bater, aborte e não entregue.
- Keystore, `*.pass`, `alias`, `credentials.json` e `credentials/` são apagados **sempre**, inclusive em erro ou Ctrl+C, pelo `trap` do script.
- O SHA-1 do certificado (`c2a356aa…95de94`) é o que o cliente OAuth Android do Google Cloud pede.

## 4. Assinar e entregar (um único comando)

```bash
bash .claude/skills/local-android-apk-build/scripts/sign_apk.sh <rotulo>
```

- **Rótulo:** branch com `/` trocado por `-`, ou uma tag. Exemplo: `feat-casal-regras-fechamento`, que gera `%USERPROFILE%\Downloads\paoduro-feat-casal-regras-fechamento.apk`.
- **O script:**
  1. baixa a keystore (`scripts/eas_credentials.py` dirige o menu do `eas credentials -p android` → preview → credentials.json → Download);
  2. move a keystore para `paoduro-sign`;
  3. grava as senhas em arquivos e confere o alias;
  4. apaga o `credentials*` do clone;
  5. assina com `C:\asdk\build-tools\36.0.0\apksigner.bat`;
  6. confere o SHA-256 do certificado;
  7. copia o APK para `Downloads` e imprime tamanho e sha256.
- **Saída esperada no final:** `limpeza: keystore, senhas e credentials.json apagados`. Se aparecer `FALHA NA LIMPEZA`, apague à mão antes de qualquer outra coisa.
- **Depois do script, confira que não sobrou nada:**

```bash
ls "$WIN_TEMP" | grep -i paoduro-sign; ls /mnt/c/pd/credentials* 2>&1 | head -1; git -C /mnt/c/pd status --short
```

- Informe ao usuário o caminho, o tamanho e o SHA-256 do APK.

## 5. Instalar por cima no `emulator-5554` e conferir o logcat

```bash
adb -s "$ADB_DEVICE" install -r "$(wslpath -w "$WIN_DOWNLOADS/paoduro-<rotulo>.apk")"   # caminho Windows; -r mantém os dados
adb -s "$ADB_DEVICE" logcat -c
adb -s "$ADB_DEVICE" shell monkey -p "$PAODURO_PACKAGE" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 6; adb -s "$ADB_DEVICE" shell pidof "$PAODURO_PACKAGE"   # tem de imprimir um pid
```

- Delegue ao `executor` a leitura de `adb -s "$ADB_DEVICE" logcat -d -s ReactNativeJS:E AndroidRuntime:E`.
- Uma saída vazia só vale como "sem erros" se o app estiver rodando (pid acima) e `adb logcat -d | wc -l` não for zero.
- Qualquer erro: pare e reporte antes de merge ou entrega.
- Para a conferência visual, use a skill `adb-visual-test`.

## 6. Final por modo

**`keep-cache`:** não remova nada. Avise que `C:\pd`, `C:\asdk` e `android/` ficaram, sem credenciais, para o próximo rebuild. Ao fim do PR, rode o modo `clean`.

**`clean`:** só depois de o APK estar em `Downloads` e conferido.

```bash
source .claude/skills/local-android-apk-build/scripts/env.sh; W="$WIN_TEMP"; [ -e "$W/paoduro-build" ] && echo "DESTINO JÁ EXISTE: pare e confira"
printf 'rmdir C:\\asdk\r\nrmdir /s /q C:\\pd\\android\r\nmove C:\\pd "%%USERPROFILE%%\\AppData\\Local\\Temp\\paoduro-build"\r\n' > "$W/pd-clean.bat"
(cd "$W" && cmd.exe /c pd-clean.bat | tail -2); rm -f "$W/pd-clean.bat"
ls -d /mnt/c/pd /mnt/c/asdk 2>&1; ls "$(wslpath -u "$SDK_WIN")" | head -3   # o SDK tem de continuar lá
cd "$W/paoduro-build" && git fetch -q origin && git checkout -q -B main origin/main && git status -sb | head -1
```

- **`rmdir C:\asdk` sem `/s`:** sem `/s` remove só o junction. **Nunca** use `rmdir /s` ou `rm -rf` em `C:\asdk`, porque isso apagaria o SDK real.
- **`C:\pd` deixa de existir.** O clone volta para `Temp\paoduro-build`, o caminho que o CLAUDE.md usa para `expo install`, na `main` e sem `android/`. O próximo build local recomeça no passo 1 com prebuild.
