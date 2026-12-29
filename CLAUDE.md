# CLAUDE.md

Orientações para o Claude Code (claude.ai/code) neste repositório. Arquitetura, regras de domínio, invariantes e checklist estão no AGENTS.md, compartilhado com qualquer agente:

@AGENTS.md

Particularidades da sua máquina (WSL, caminhos do Windows, emulador, cache de build) vão num `CLAUDE.local.md` na raiz. Ele está no `.gitignore` e o Claude Code o carrega automaticamente.

## Skills e subagentes do projeto

- **Skills** em `.claude/skills/`:
  - `nexo-domain-rules`: regras financeiras;
  - `two-device-sync-tdd`: obrigatória para sync, backup e reset;
  - `local-android-apk-build`: APK assinado sem cota do EAS. Configure os caminhos em `scripts/env.sh`;
  - `adb-visual-test` e `wsl-expo-verify`;
  - `maestro-e2e`: fluxos E2E em `.maestro/` (também como servidor MCP, pelo `.mcp.json`);
  - `android-widgets`: widgets da tela inicial (tamanhos, fundo, configuração, teste no launcher);
  - `novo-parser-de-banco`: banco novo ou formato que mudou na captura de notificações, a partir do Gravador de Diagnóstico;
  - `map-project-memory`: atualiza o `PROJECT-STATE.md`;
  - auditorias: `accounting-perf-security-audit` (contas, SQLite, privacidade) e `ux-ui-ergonomics-audit`;
  - `fintech-product-ideation`: novas funcionalidades, avaliadas por impacto e esforço;
  - `token-lean-execution`: modo econômico de execução.

  As especificações de etapas antigas saíram em 2026-12; o histórico fica no Git.
- **Subagentes** em `.claude/agents/`:
  - `executor` (Haiku) cuida do trabalho mecânico: buscas, `git status`/`diff`, `logcat`, `tsc` e `eslint`;
  - `orquestrador` (Opus) cuida de arquitetura, migrations, regras contábeis e E2EE, quando isso precisa rodar como subagente.

  Não delegue sem revisar um resultado que precisa ser julgado pelas regras de domínio.
- **Polimento visual:** `/impeccable` (`audit`, `polish`, `layout`), uma tela por vez, sem quebrar layouts já validados. Proponha antes de aplicar em massa.

## Fluxo

- Commits e PRs só quando pedido. Se estiver na `main`, crie uma branch antes.
- No núcleo crítico (item 6 do AGENTS.md), o ciclo é Red → Green → Refactor: teste falhando primeiro.
- Mudanças só de UI ou texto seguem o fluxo direto: editar, depois lint e typecheck.
- Textos novos de interface passam pelo `design:ux-copy`, no tom pt-BR do app. Para limpar código antes do PR, use o `/simplify` embutido.
