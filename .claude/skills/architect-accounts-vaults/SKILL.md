---
name: architect-accounts-vaults
description: Implementa a gestão completa de Contas Bancárias, Vouchers, Dinheiro Físico, Caixinhas/Investimentos atrelados a contas e Transferências Internas (Banco<->Banco, Banco<->Caixinha, Banco<->Físico) na Migration v7.
---

# Skill: Arquitetura de Contas, Vouchers, Caixinhas e Transferências Internas

## Contexto Arquitetural Estrito
- **Banco de Dados:** SQLite via `expo-sqlite` ~58.0.15 (`budgetcontrol.db`).
- **Migrações Existentes:** `v1_initial.ts` até `v6_comprehensive_indexing.ts` (NÃO MODIFICAR).
- **Nova Migração:** Criar `src/db/migrations/v7_accounts_transfers_and_shared.ts` e registrá-la no pipeline de `src/db/database.ts`.

## Termos Proibitivos (Guardrails Anti-Alucinação)
1. **PROIBIDO** alterar qualquer arquivo das migrações `v1` a `v6`.
2. **PROIBIDO** usar a API legada `db.transaction()` com callbacks; use estritamente `db.withTransactionAsync`, `db.runAsync`, `db.getAllAsync`, `db.getFirstAsync` e `db.prepareAsync` do `expo-sqlite` ~58.0.15.
3. **PROIBIDO** contabilizar transações com `classification = 'transferencia_interna'` nas queries de soma de Receitas (`totalIncome`) ou Despesas (`fixedExpense`, `variableExpense`) em `TransactionRepository.getSummaryByRange`, `getCategoryExpensesByRange`, `getMonthlyHistoryByRange` ou no cálculo de Renda Mensal. Transferência interna apenas move saldo entre carteiras/caixinhas!
4. **PROIBIDO** descontar do saldo da conta bancária (`accounts.balance`) no momento em que o usuário lança uma compra no Cartão de Crédito (`credit_card_id IS NOT NULL`). Compras no crédito acumulam na fatura (`credit_card_invoices`) e o saldo da conta bancária só é reduzido quando a fatura é paga (`addInvoicePayment`).
5. **PROIBIDO** fazer operações de soma/subtração de saldo em JavaScript sem arredondar para centavos (`Math.round(val * 100) / 100`).

## Atividades Estruturadas de Implementação

### 1. Modelagem SQL na Migration v7 (`src/db/migrations/v7_accounts_transfers_and_shared.ts`)
A migration v7 deve ser transacional e idempotente (verificando se colunas existem via `PRAGMA table_info` antes de `ALTER TABLE`):

```sql
-- 1. Tabela de Contas, Vouchers e Carteira Física
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('checking', 'voucher', 'cash', 'investment')),
  balance REAL NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#8B5CF6',
  icon TEXT NOT NULL DEFAULT 'account-balance',
  is_favorite INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_order ON accounts(is_active DESC, display_order ASC, name ASC);

-- 2. Vínculo de Caixinhas/Metas (savings_goals) com Conta Bancária
-- Permite que uma conta (ex: Nubank) tenha múltiplas caixinhas (Emergência, Viagem, Principal)
ALTER TABLE savings_goals ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE savings_goals ADD COLUMN yield_label TEXT; -- ex: "100% do CDI"
CREATE INDEX IF NOT EXISTS idx_savings_goals_account ON savings_goals(account_id);

-- 3. Vínculo de Cartões de Crédito (credit_cards) com Conta e Categoria Padrão
ALTER TABLE credit_cards ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE credit_cards ADD COLUMN payment_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_credit_cards_account ON credit_cards(account_id);

-- 4. Expansão de Transações para Contas e Transferências Internas
ALTER TABLE transactions ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN destination_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN savings_goal_id TEXT REFERENCES savings_goals(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN transfer_type TEXT CHECK (
  transfer_type IS NULL OR transfer_type IN (
    'bank_to_bank',   -- Entre bancos (ex: Itaú -> Nubank)
    'bank_to_vault',  -- Guardar na Caixinha (Conta -> Caixinha)
    'vault_to_bank',  -- Resgatar da Caixinha (Caixinha -> Conta)
    'bank_to_cash',   -- Saque (Banco -> Dinheiro Físico)
    'cash_to_bank'    -- Depósito (Dinheiro Físico -> Banco)
  )
);

CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id) WHERE account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_dest_account ON transactions(destination_account_id) WHERE destination_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_savings_goal ON transactions(savings_goal_id) WHERE savings_goal_id IS NOT NULL;
```

*Nota sobre `categories.classification`:* Caso haja constraint `CHECK` apenas na tabela `categories`, mantenha `categories.classification` para categorias normais e suporte `classification = 'transferencia_interna'` na tabela `transactions`. Crie uma categoria técnica oculta ou padrão (`cat-transferencia`) se `transactions.category_id` exigir `NOT NULL`.

### 2. Regras de Negócio no `AccountRepository.ts` e `TransactionRepository.ts`
Implemente a atualização atômica de saldos dentro de `db.withTransactionAsync`:
- **Receita (`classification === 'receita'`):**
  - Incrementa `accounts.balance` da conta `account_id` (ex: Salário cai no Itaú; Vale Alimentação cai no Voucher Alimentação).
- **Despesa à Vista (`despesa_fixa` ou `despesa_variavel` com `credit_card_id == null`):**
  - Decrementa `accounts.balance` da conta `account_id` (ex: Compra na Padaria desconta do Voucher ou do Nubank).
- **Despesa no Cartão de Crédito (`credit_card_id != null`):**
  - O usuário escolhe livremente a categoria da despesa (ex: `Alimentação > Restaurante`) e o cartão.
  - Incrementa a fatura aberta do cartão (`credit_card_invoices`), **sem** descontar de `accounts.balance` no ato da compra.
  - No pagamento da fatura (`CreditCardRepository.addInvoicePayment`), solicita de qual `account_id` sairá o dinheiro (pré-selecionando `credit_cards.account_id`) e desconta de `accounts.balance`.
- **Transferência Interna (`classification === 'transferencia_interna'`):**
  - **`bank_to_bank` / `bank_to_cash` / `cash_to_bank`:** Decrementa `amount` de `account_id` (origem) e incrementa `amount` em `destination_account_id` (destino).
  - **`bank_to_vault` (Guardar na Caixinha):** Decrementa `amount` do saldo livre da conta (`account_id`) e incrementa `amount` em `savings_goals.current_amount` (`savings_goal_id`).
  - **`vault_to_bank` (Resgatar da Caixinha):** Decrementa `amount` de `savings_goals.current_amount` (`savings_goal_id`) e incrementa `amount` no saldo livre da conta (`account_id`).
- **Exclusão ou Edição de Transação (`delete` / `update`):**
  - Deve reverter matematicamente o impacto da transação antiga no saldo da conta/caixinha antes de aplicar o novo valor ou excluir, garantindo integridade contábil absoluta.
- **Ajuste Rápido de Saldo ("Alterar Saldo Atual"):**
  - Método `AccountRepository.adjustBalance(db, accountId, newBalance, createAdjustmentTx)` para que, ao instalar o app em um novo aparelho ou conferir o banco, o usuário possa digitar diretamente quanto possui em cada Conta/PIX, Voucher ou Dinheiro Físico.

### 3. Remodelagem da Aba `src/app/(tabs)/cards.tsx` (Contas, Saldos, Caixinhas & Cartões)
- Transforme a aba em uma central completa de patrimônio e passivos dividida em 3 blocos expansíveis ou segmentados:
  1. **Minhas Contas & Carteiras (Saldos Livres):** Lista Nubank, Itaú, Banco do Brasil, Voucher/VA, Dinheiro Físico. Exibe o Saldo Livre atual, botão `"Ajustar Saldo"` e botão `"Transferir"`.
  2. **Caixinhas & Investimentos por Conta:** Dentro do card de cada banco (ou na seção de Caixinhas), exibe o Saldo Livre separado de cada Caixinha atrelada (ex: *Nubank Conta: R$ 100,00 | Caixinha Principal: R$ 1.278,00 | Caixinha Viagem: R$ 2.789,00 | Caixinha Emergência: R$ 200,00*). Inclua botões diretos de **`+ Guardar`** (`bank_to_vault`) e **`- Resgatar`** (`vault_to_bank`).
  3. **Cartões de Crédito:** Exibe faturas abertas, limites, conta bancária atrelada (`account_id`), categoria de pagamento vinculada (`payment_category_id`) e botão de pagar fatura descontando do saldo da conta.
