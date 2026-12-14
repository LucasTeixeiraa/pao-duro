---
name: refactor-context-and-sqlite
description: Modulariza o FinancialContext.tsx mantendo compatibilidade de hook, cria Triggers SQLite de consistência visual e garante ordem topológica nas exclusões.
---

# Skill 6: Modularização do FinancialContext e Triggers SQLite

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** alterar os nomes das propriedades exportadas por `useFinancial()` sem atualizar todas as telas consumidoras.
2. **PROIBIDO** executar deleção em massa de tabelas sem respeitar a ordem topológica das Foreign Keys.
