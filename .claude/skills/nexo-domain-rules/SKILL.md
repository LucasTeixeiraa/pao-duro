---
name: nexo-domain-rules
description: Regras de negócio do Pão Duro (antigo Nexo Financial) (lançamentos, categorias, contas, caixinhas, faturas, rateio do casal). Use ao implementar ou alterar qualquer lógica financeira, schema, repositório ou domínio.
---

# Regras de domínio — Pão Duro

## Compatibilidade: ninguém perde dados ao atualizar
O app está publicado e em uso com dados reais.
- Migration só **acrescenta** (tabela, coluna, índice). Nunca apaga tabela ou coluna, nunca troca IDs, nunca reedita uma migration distribuída.
- Um backup de qualquer versão publicada tem de restaurar na atual; campo novo é opcional.
- `src/db/__tests__/upgradeFromRelease.test.ts` precisa continuar verde: ele sobe um banco completo de cada versão publicada e compara linha a linha.
- Pacote Android e chave de assinatura não mudam: trocar qualquer um instala outro app, vazio.

## Regras
1. **Lançamentos**: receita, despesa fixa, despesa variável e transferência interna. Valores em centavos inteiros (`src/utils/currencyMath.ts`).
2. **Categorias/subcategorias**: todo lançamento tem categoria; subcategoria opcional.
3. **De qual conta sai**: forma de pagamento e categoria têm uma conta padrão. A ordem está em `src/domain/funding/resolveAccount.ts`: conta trocada à mão → forma que a pessoa escolheu → categoria → forma pré-selecionada → primeira ativa. Crédito não usa conta: vai para a fatura. Trocar a conta padrão não mexe em lançamento antigo. O saldo da conta é atualizado automaticamente ao criar, editar ou excluir o lançamento, na mesma transação SQL (`withTransactionAsync`).
4. **Movimentação entre contas e caixinhas**: banco↔banco, banco↔caixinha, banco↔dinheiro. Debita origem e credita destino atomicamente; não conta como receita nem despesa. Um único caminho de código para transferências.
5. **Pagamento de fatura de cartão**: compra no crédito não mexe no saldo da conta; o pagamento da fatura debita a conta escolhida e abate a fatura.
6. **Quitação de dívida do casal**: fechamento calcula quem deve a quem e a quitação gera o registro de acerto (`couple_settlements`) ajustando os saldos.
7. **Rateio**:
   - Só habilitado quando existe **conta compartilhada** (dois apps pareados lançando em conjunto). Sem pareamento, a UI de rateio fica oculta.
   - Ponderado pela **renda de cada pessoa**; o percentual vem pré-preenchido e é **editável** por lançamento.
   - Sobra de centavos segue a regra do resto de `currencyMath`.
8. **Conta fixa**: cada vencimento é lançado, ignorado ou pendente (`src/utils/recurrence.ts`). Ignorar (`fixed_expense_skips`) não lança nada e vale pelo mesmo critério do lançado: mesmo mês nas mensais, meio intervalo nas semanais e quinzenais. O que falta pagar vem sempre de `getPendingDueDates`. Lançar uma ignorada tira o "ignorar"; mudar a recorrência limpa as ignoradas.

## Ao aplicar
- Excluir/editar sempre reverte o efeito de saldo anterior antes de aplicar o novo.
- Nova tabela → atualizar `src/db/backupRestore.ts`.
- Telas consomem apenas `useFinancial()`.
