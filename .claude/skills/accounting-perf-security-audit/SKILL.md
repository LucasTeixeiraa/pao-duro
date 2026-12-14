---
name: accounting-perf-security-audit
description: Audita consistência contábil, performance do SQLite/FlashList e segurança/privacidade dos dados locais e sincronização.
---

# Skill: Auditoria Contábil, Performance e Segurança

1. **Consistência Contábil e Matemática:**
   - Confira se `Saldo Livre das Contas + Saldo em Caixinhas` bate com o patrimônio exibido.
   - Valide se `transferencia_interna` (Banco ↔ Banco, Banco ↔ Caixinha, Banco ↔ Físico) NÃO infla Receitas nem Despesas do mês.
   - Valide se compras no Crédito acumulam na fatura sem descontar da conta corrente antes do pagamento, e se o pagamento de fatura aparece no Extrato com opção de desfazer.
   - Valide o cálculo do casal ("A Dois"): rateio ponderado pela renda (ignorando `cat-reembolsos`), edição manual de porcentagem somando 100% e quitação mensal.
2. **Performance e SQLite:**
   - Verifique se queries de extrato e dashboard usam índices, paginação sem loop infinito (`hasMore` / lock) e sem re-renderizações desnecessárias no `FinancialContext`.
3. **Segurança e Privacidade:**
   - Valide se o Modo Privacidade (ícone de olho) oculta todos os valores sensíveis em todas as abas.
   - Garanta que o backup no Google Drive usa escopo restrito (`drive.file`), não envia fotos (`receipt_uri`) e que a sincronização do casal trafega criptografada sem expor gastos individuais.
