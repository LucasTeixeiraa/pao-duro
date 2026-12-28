---
name: adb-visual-test
description: Opera, tira screenshots e lê logs do app Android conectado via ADB no WSL para validação visual e de fluxos.
---

# Teste visual via ADB

Para validar uma tela, testar navegação ou investigar um erro no aparelho ou emulador conectado.

## Antes de começar

- `adb devices` tem de mostrar um `device`. Trabalhe só no emulador (`ADB_DEVICE`, padrão `emulator-5554`).
- **Dados reais:** se o app instalado tiver dados de alguém, não teste nele. Gere um build de teste com outro pacote (`applicationId` com o sufixo `.teste`, no `android/app/build.gradle` gerado) e restaure um backup fictício. Um não enxerga o banco do outro.
- As capturas vão para uma pasta fora do repositório, em `OUT` (o scratchpad da sessão). Nunca as commite.

## Abrir uma tela

```bash
adb shell "am start -a android.intent.action.VIEW -d 'budgetcontrol:///<rota>' <pacote>"
```

Rotas: `dashboard`, `transactions`, `cards`, `goals?tab=analysis`, `goals?tab=couple&view=settlement&at=1`, `settings?open=backup`, `events`, `weekly-review`, `installment-simulator?cents=240000&count=12`, `calendar`. O Lançar é a raiz. Logo depois de instalar, abra `dashboard` primeiro e espere uns 6 segundos: o banco pode estar sendo atualizado.

## Ver e tocar

```bash
S=.claude/skills/adb-visual-test/scripts; export OUT=<scratchpad>/shots
bash $S/shot.sh inicio                      # captura
bash $S/shot.sh -m montagem inicio extrato  # junta capturas já feitas numa imagem só (menos leituras)
python3 $S/ui.py dump                       # elementos e coordenadas
python3 $S/ui.py tap "Salvar despesa"       # toca pelo texto; um número no fim escolhe o n-ésimo
python3 $S/ui.py small                      # alvos menores que 48dp
```

- Leia a montagem com a ferramenta de imagens. Procure texto cortado, contraste, alinhamento e valores que não batem.
- **Fechar o teclado:** `adb shell input keyevent 111`. A tecla Voltar (4) também sai da tela.
- **Rolar:** `adb shell input swipe 540 1500 540 500 250`. No Lançar, comece acima do rodapé (y < 1700).
- Botão `sm` aparece em `small` com 36dp: o `hitSlop` completa os 48dp.

## Conferir de verdade

- Some à mão pelo menos um total da tela.
- Repita com **Ocultar valores** ligado.
- QR Code: leia a captura com um decodificador de fora do app. O que o próprio app lê não prova nada.
- Widgets: `adb shell input keyevent 3` volta à tela inicial.

## Erros

```bash
adb logcat -c                                             # antes do fluxo
adb logcat -d -s ReactNativeJS:E ReactNativeJS:W AndroidRuntime:E
```

Saída vazia só vale como "sem erros" se o app estiver rodando (`adb shell pidof <pacote>`).
