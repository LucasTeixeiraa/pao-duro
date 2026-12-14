---
name: architect-shared-expenses
description: Implementa Gastos em Comum com porcentagem pré-preenchida e editável na tela de lançamento, cálculo ponderado pela renda mensal e fechamento de contas do casal.
---

# Skill 3: Gastos em Comum com Porcentagem Pré-Preenchida Editável e Acerto Mensal

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** usar tags para marcar gastos em comum; use estritamente `is_shared` (0 ou 1) em `transactions`.
2. **PROIBIDO** permitir que a soma de `custom_my_weight_pct` + `custom_partner_weight_pct` seja diferente de 100.
3. **PROIBIDO** incluir a categoria `cat-reembolsos` ou `transferencia_interna` na soma automática da Renda Mensal.
