---
name: architect-accounts-vaults-crud
description: Cria a Migration v7 e implementa CRUD completo (Criar, Editar, Excluir com confirmação) de Contas/Carteiras, Caixinhas e Cartões, vínculo 1-toque com Método de Pagamento e Transferências Internas.
---

# Skill 2: Contas, Carteiras, Caixinhas, Cartões (CRUD Completo) e Vínculo 1-Toque

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** alterar as migrações v1 a v6. Crie `src/db/migrations/v7_accounts_transfers_and_shared.ts` e registre-a em `src/db/database.ts`.
2. **PROIBIDO** apagar transações históricas ao excluir uma Conta/Carteira (`accounts`) ou Cartão (`credit_cards`). Ao excluir uma Conta, faça `UPDATE transactions SET account_id = NULL WHERE account_id = ?` e `UPDATE transactions SET destination_account_id = NULL WHERE destination_account_id = ?` dentro de `db.withTransactionAsync`.
3. **PROIBIDO** perder o saldo guardado ao excluir uma Caixinha (`savings_goals`). Se `current_amount > 0` e a caixinha possuir `account_id` vinculado, devolva automaticamente o saldo (`current_amount`) somando-o ao `balance` da conta principal (`accounts.balance`) dentro da mesma transação SQLite antes do `DELETE FROM savings_goals WHERE id = ?`.
4. **PROIBIDO** somar transações onde `classification = 'transferencia_interna'` nos cálculos de Receita ou Despesa do mês.
