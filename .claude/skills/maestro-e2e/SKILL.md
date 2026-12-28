---
name: maestro-e2e
description: Roda e escreve fluxos E2E do Maestro (.maestro/) no emulador Android, inclusive a partir do WSL com o Maestro do Windows. Use para validar um PR no aparelho, criar um fluxo novo ou usar o servidor MCP do Maestro.
---

# Testes E2E com Maestro

Os fluxos ficam em `.maestro/` e rodam contra o app **instalado** no emulador: um APK local (`local-android-apk-build`) ou um development build. O Maestro não compila nada.

## Rodar

```bash
.claude/skills/maestro-e2e/scripts/maestro.sh test .maestro/smoke.yaml   # um fluxo
.claude/skills/maestro-e2e/scripts/maestro.sh test .maestro/             # todos (subflows/ fica de fora)
```

O wrapper:
- passa `--device $ADB_DEVICE` (padrão `emulator-5554`) e `-e APP_ID=$PAODURO_PACKAGE`;
- usa o `maestro` do PATH se existir (Linux/macOS);
- no WSL sem ele, chama o `maestro.bat` do Windows por um `.bat` temporário (o `cmd.exe` não aceita as aspas vindas do WSL), converte caminhos para `\\wsl.localhost\...` e força UTF-8.

**Variáveis:**

| Variável | Padrão | O que é |
|---|---|---|
| `MAESTRO_WIN_DIR` | `%USERPROFILE%\maestro-cli\maestro` | Pasta do Maestro no Windows (com `bin\` e `lib\`) |
| `JAVA_HOME_WIN` | `C:\Program Files\Java\jdk-21` | Java 17+ no Windows |
| `ADB_DEVICE` | `emulator-5554` | Aparelho |
| `PAODURO_PACKAGE` | `com.lucasteixeira.budgetcontrol` | `android.package` do `app.json` |

**Instalar no Windows:**
1. Baixe `maestro.zip` de <https://github.com/mobile-dev-inc/maestro/releases/latest>.
2. Extraia em `%USERPROFILE%\maestro-cli`.

Validado com o Maestro 2.14.0 e o `adb` do Windows.

**Falhou?** A saída traz a pasta de depuração (`C:\Users\<você>\.maestro\tests\<data>`), com `maestro.log` e uma captura por passo. Leia a captura do passo que falhou antes de mexer no fluxo.

## Servidor MCP

O `.mcp.json` registra `maestro`, que chama `maestro.sh mcp`. As ferramentas são:
- `inspect_screen`: árvore de UI;
- `take_screenshot`;
- `run`: um fluxo YAML inline.

Úteis para descobrir seletores antes de escrever o fluxo.

## Escrever um fluxo

- **Cabeçalho:** `appId: ${APP_ID}`.
- **Começo:** `runFlow: subflows/abrir.yaml`, que abre o app, pula o primeiro uso guiado (só aparece num app vazio) e espera o Lançar. Ele abre com o teclado numérico, que cobre a barra de abas: depois use `hideKeyboard`.
- **Seletores:** prefira o `accessibilityLabel`, que o Maestro casa como texto, a um `testID` novo. Só acrescente `testID` quando não houver rótulo estável.
- **Texto é regex de casamento completo:**
  - escape `$` (`R\\$`);
  - use `.*` nas pontas quando o rótulo tiver mais coisa (ex.: `"Salvar despesa.*"`, que vira "Salvar despesa · R$ ••••••" com valor).
- **Moeda:** o espaço depois de `R$` é **NBSP** (U+00A0). Use `R\\$[\\s\\u00A0]?\\d`.
- **Prova reversa:** um `assertNotVisible` novo só vale depois de você ver o `assertVisible` equivalente passar no caso oposto. Sem isso, um seletor errado passa sempre.
- **Nunca use `clearState`.** O emulador pode ter dados restaurados de um backup pessoal.
  - Fluxos que gravam usam a descrição "Teste Maestro" e terminam apagando com `subflows/apagar-teste-maestro.yaml`, que também limpa sobras de execuções que falharam.
  - Nenhum dado pessoal (nomes, valores reais) entra nos fluxos.
- **Modal longo:** `scrollUntilVisible` antes de tocar em botões do fim (ex.: "Excluir lançamento" no `EditTransactionModal`).

## Fluxos atuais

| Fluxo | O que confere |
|---|---|
| `smoke.yaml` | O app abre e navega pelas cinco abas |
| `lancar-despesa.yaml` | Lança R$ 1,23, encontra no Extrato e exclui |
| `privacidade.yaml` | Com o Modo Privacidade ligado, nenhuma aba mostra `R$` com dígitos (prova reversa feita) |
