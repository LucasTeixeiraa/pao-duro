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
  - `map-project-memory`: atualiza o `PROJECT-STATE.md`.

  Várias outras são specs de etapas já aplicadas; confira o código antes de segui-las.
- **Subagentes** em `.claude/agents/`:
  - `executor` (Haiku) cuida do trabalho mecânico: buscas, `git status`/`diff`, `logcat`, `tsc` e `eslint`;
  - `orquestrador` (Opus) cuida de arquitetura, migrations, regras contábeis e E2EE, quando isso precisa rodar como subagente.

  Não delegue sem revisar um resultado que precisa ser julgado pelas regras de domínio.
- **Polimento visual:** `/impeccable` (`audit`, `polish`, `layout`), uma tela por vez, sem quebrar layouts já validados. Proponha antes de aplicar em massa.

## Fluxo

- Commits e PRs só quando pedido. Se estiver na `main`, crie uma branch antes.
- No núcleo crítico (item 6 do AGENTS.md), o ciclo é Red → Green → Refactor: teste falhando primeiro.
- Mudanças só de UI ou texto seguem o fluxo direto: editar, depois lint e typecheck.
