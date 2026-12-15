---
name: token-lean-execution
description: Modo de execução econômico em tokens. Use em toda tarefa deste projeto para manter respostas curtas e leituras mínimas.
---

# Execução enxuta

- **Respostas curtas**: resultado direto, sem recapitular o pedido nem narrar passos. Listas em vez de parágrafos.
- **Ler só o necessário**: buscar com grep e ler trechos (offset/limit) em vez de arquivos inteiros; não reler o que já está no contexto; não varrer o projeto — usar `PROJECT-STATE.md` para contexto.
- **Sem alteração em massa de telas antes de aprovação**: propor o plano (arquivos e mudança em 1 linha cada) e aguardar o ok. Correções pontuais pedidas pelo usuário podem ser feitas direto.
- **Não mexer em `/mcp`** nem autenticar/configurar serviços externos não usados pelo projeto (Datadog, Linear, Slack, etc.).
- **Subagentes com parcimônia**: só os do projeto, quando compensam. O `executor` (Haiku) fica com o trabalho mecânico e volumoso (buscas amplas, `tsc`/`eslint`, `logcat`). O `orquestrador` (Opus) entra só em revisão de núcleo crítico. Tarefa pequena se faz direto, sem delegar.
- Verificação: rodar `wsl-expo-verify` uma vez ao final, não a cada edição.
