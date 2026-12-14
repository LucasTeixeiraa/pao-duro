---
name: nexo-domain-rules
description: Regras de negócio do Nexo Financial (lançamentos, categorias, contas, caixinhas, faturas, rateio do casal). Use ao implementar ou alterar qualquer lógica financeira, schema, repositório ou domínio.
---

# Regras de domínio — Nexo Financial

O app atual é apenas a **base das regras de negócio**. Não há obrigação de compatibilidade com versões antigas de teste (schema, migrações, backups e IDs podem ser refeitos).

## Regras
1. **Lançamentos**: receita, despesa fixa, despesa variável e transferência interna. Valores em centavos inteiros (`src/utils/currencyMath.ts`).
2. **Categorias/subcategorias**: todo lançamento tem categoria; subcategoria opcional.
3. **Vínculo categoria/conta**: a categoria (ou método de pagamento) aponta para uma conta, e o saldo da conta é atualizado automaticamente ao criar, editar ou excluir o lançamento, na mesma transação SQL (`withTransactionAsync`).
4. **Movimentação entre contas e caixinhas**: banco↔banco, banco↔caixinha, banco↔dinheiro. Debita origem e credita destino atomicamente; não conta como receita nem despesa. Um único caminho de código para transferências.
5. **Pagamento de fatura de cartão**: compra no crédito não mexe no saldo da conta; o pagamento da fatura debita a conta escolhida e abate a fatura.
6. **Quitação de dívida do casal**: fechamento calcula quem deve a quem e a quitação gera o registro de acerto (`couple_settlements`) ajustando os saldos.
7. **Rateio**:
   - Só habilitado quando existe **conta compartilhada** (dois apps pareados lançando em conjunto). Sem pareamento, a UI de rateio fica oculta.
   - Ponderado pela **renda de cada pessoa**; o percentual vem pré-preenchido e é **editável** por lançamento.
   - Sobra de centavos segue a regra do resto de `currencyMath`.

## Ao aplicar
- Excluir/editar sempre reverte o efeito de saldo anterior antes de aplicar o novo.
- Nova tabela → atualizar `src/db/backupRestore.ts`.
- Telas consomem apenas `useFinancial()`.
