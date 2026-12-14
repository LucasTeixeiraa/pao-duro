---
name: adb-visual-test
description: Opera, tira screenshots e lê logs do app Android conectado via ADB no WSL para validação visual e de fluxos.
---

# Instruções de Teste Visual via ADB

Sempre que precisar validar visualmente uma tela, testar navegação ou investigar erros em tempo de execução no aparelho/emulador conectado:

1. **Verificar conexão:** Rode `adb devices` para confirmar que há um `device` ativo.
2. **Capturar tela atual para análise visual:**
   - Capture e salve temporariamente: `adb exec-out screencap -p > /tmp/screen.png`
   - Leia a imagem `/tmp/screen.png` usando sua ferramenta de leitura de arquivos/imagens para inspecionar alinhamento, cores, truncamento de porcentagens e componentes.
3. **Simular interações (Toque, Texto e Rolagem):**
   - Inspecionar árvore de elementos/coordenadas na tela: `adb shell uiautomator dump /sdcard/ui.xml && adb pull /sdcard/ui.xml /tmp/ui.xml`
   - Tocar em coordenadas `(X, Y)`: `adb shell input tap X Y`
   - Rolar tela (Swipe): `adb shell input swipe X1 Y1 X2 Y2 300`
   - Voltar: `adb shell input keyevent 4`
4. **Ler erros e crashes em tempo real:**
   - `adb logcat -d -s ReactNativeJS:E AndroidRuntime:E`
