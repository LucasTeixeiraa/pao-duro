---
name: wsl-expo-verify
description: Roda typecheck, lint e checagem de dependências do Expo no WSL usando o node.exe do Windows. Use antes de declarar qualquer tarefa concluída ou quando o usuário pedir para verificar/validar o projeto.
---

# Verificação no WSL

> Só vale para quem desenvolve no WSL **sem** Node Linux instalado. Com Node 22.5+ nativo (Linux, macOS, Windows ou WSL com nvm), use direto `npx tsc --noEmit`, `npx expo lint` e `npm test`.

Não há Node Linux no PATH e `npx` (Windows) falha em caminhos UNC. Chame o `node.exe` direto nos binários locais, com cwd na raiz do projeto:

```bash
NODE="/mnt/c/Program Files/nodejs/node.exe"
"$NODE" node_modules/typescript/bin/tsc --noEmit
"$NODE" node_modules/eslint/bin/eslint.js src
"$NODE" node_modules/expo/bin/cli install --check
```

- Saída vazia com exit 0 = aprovado.
- Rode os três após mudanças de código; reporte só erros (arquivo:linha) ou "tudo passou".
- Não use `npx`, não instale Node/nvm sem pedido do usuário.
- Para instalar pacotes: `"$NODE" node_modules/expo/bin/cli install <pacote>`.
