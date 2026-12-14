# SQLite Performance Audit — BudgetControl
> Gerado em: 06/11/2026 (Ambiente: Expo SDK 58 / expo-sqlite / SQLite WAL)

---

## 1. Risk Summary

| Nível de Risco | Quantidade | Principais Ocorrências |
| :--- | :---: | :--- |
| 🔴 **Crítico** | **3** | Carga irrestrita de todas as transações em memória (`getAll()` sem `LIMIT`); Incompatibilidade de índice funcional em `date LIKE ?` vs `substr(date, 1, 7)`; `LEFT JOIN ... ON (c.id = t.category_id OR c.name = t.category_name)` forçando nested loop scan. |
| 🟡 **Atenção** | **4** | Ausência de índices compostos de cobertura para agregações do dashboard; Faturas e pagamentos sem índice em `(credit_card_id, status, period_end)`; `PRAGMA synchronous` padrão (FULL) degradando escrita flash; `SELECT *` em listagens volumosas. |
| 🟢 **Conforme** | **5** | `PRAGMA journal_mode = WAL` ativo; `PRAGMA foreign_keys = ON` ativo; Queries 100% parametrizadas (zero SQL Injection); Transações atômicas com `db.withTransactionAsync`; Sistema de versionamento via `user_version` pronto para migrações incrementais. |

---

## 2. Schema Analysis & Index Mapping

### 2.1 Tabela `transactions` (Principal tabela transacional)
- **Colunas**: 17 (`id`, `title`, `description`, `amount`, `date`, `classification`, `category_id`, `category_name`, `category_icon`, `category_color`, `subcategory`, `payment_method_id`, `payment_method_name`, `credit_card_id`, `is_fixed`, `fixed_expense_id`, `created_at`).
- **Índices Atuais (`v1_initial.ts`)**:
  - `idx_tx_date` em `transactions(date DESC)`
  - `idx_tx_category` em `transactions(category_id)`
  - `idx_tx_credit_card` em `transactions(credit_card_id)`
  - `idx_tx_fixed_exp` em `transactions(fixed_expense_id)`
  - `idx_tx_month` em `transactions(substr(date, 1, 7))`
- **Gargalos Detectados**:
  1. **Incompatibilidade de Índice em `WHERE date LIKE '2026-11%'`**:
     O índice funcional `idx_tx_month` foi criado sobre `substr(date, 1, 7)`. No SQLite, um índice funcional só é aproveitado pelo planejador se a cláusula `WHERE` utilizar exatamente a mesma expressão: `WHERE substr(date, 1, 7) = ?`. As consultas em `TransactionRepository` utilizam `WHERE date LIKE ?` (`${monthKey}%`), forçando o SQLite a ignorar `idx_tx_month` e realizar scan por B-Tree ou tabela.
  2. **Ausência de Índice Composto de Cobertura (Covering Index)**:
     O cálculo do Dashboard (`getMonthlySummary`) e Distribuição de Gastos (`getCategoryExpensesByMonth`) filtra por `date` e `classification` e soma `amount`. Sem um índice composto `(date, classification, amount)`, o SQLite precisa buscar cada linha na tabela principal (Table B-Tree Data Pages).

### 2.2 Tabela `credit_card_invoices` & `invoice_payments`
- **Índices Atuais**:
  - `idx_invoices_card` em `credit_card_invoices(credit_card_id)`
  - `idx_inv_pay_invoice` em `invoice_payments(invoice_id)`
- **Gargalos Detectados**:
  - A query `getCurrentInvoice` busca: `WHERE credit_card_id = ? AND status = 'open' ORDER BY period_end DESC LIMIT 1`. O índice atual contém apenas `credit_card_id`, exigindo ordenação em memória temporária (*Temp B-Tree sort*) para cada consulta de fatura.

### 2.3 Tabelas `fixed_expenses` & `savings_goals`
- **Índices Atuais**: Apenas Primary Keys (`id`).
- **Gargalos Detectados**:
  - `fixed_expenses` é rotineiramente consultada com ordenação `ORDER BY due_day ASC, title ASC` e filtrada no contexto por `active = 1`.
  - `savings_goals` é consultada com `ORDER BY is_completed ASC, created_at DESC`.

---

## 3. Query Patterns & Repository Audit

### 3.1 `TransactionRepository`
| Método | Tipo | Has LIMIT | Parameterized | Uso de Índice | Classificação | Problema & Ação |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `getAll(db)` | SELECT | ❌ Não | ✅ Sim | 🟡 Parcial (`idx_tx_date`) | 🔴 **Crítico** | Chamado no boot pelo `FinancialContext`. Traz milhares de linhas para a memória RAM do JavaScript. Adicionar paginação e limitar a tela inicial ao mês ativo. |
| `getByMonth(db, m)` | SELECT | ❌ Não | ✅ Sim | 🟡 Parcial | 🟡 **Atenção** | Usa `date LIKE ?`. Alterar para `WHERE substr(date, 1, 7) = ?` ou range `date >= ? AND date <= ?`. |
| `getMonthlySummary(db, m)` | SELECT | N/A (Agg) | ✅ Sim | 🟡 Parcial | 🟡 **Atenção** | Sumariza 3 classificações. Com índice composto `(date, classification, amount)`, torna-se um *Index Only Scan* sem ler páginas de dados. |
| `getCategoryExpensesByMonth(db, m)` | SELECT | N/A (Agg) | ✅ Sim | 🔴 Nenhum no JOIN | 🔴 **Crítico** | Cláusula `LEFT JOIN categories c ON (c.id = t.category_id OR c.name = t.category_name)`. O `OR` no predicado de junção destrói o uso de índice na chave primária de `categories`, forçando produto cartesiano. |
| `getAvailableMonths(db)` | SELECT | ❌ Não | ✅ Sim | 🟡 Parcial | 🟢 **OK** | Usa `SELECT DISTINCT substr(date, 1, 7)`. Com o índice funcional, o agrupamento é eficiente. |
| `insert / update / delete` | DML | N/A | ✅ Sim | ✅ PK / Index | 🟢 **Excelente** | Totalmente parametrizado, seguro contra injeção e atômico. |

### 3.2 `CreditCardRepository`
| Método | Tipo | Has LIMIT | Parameterized | Uso de Índice | Classificação | Problema & Ação |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `getCurrentInvoice` | SELECT | ✅ `LIMIT 1` | ✅ Sim | 🟡 Parcial | 🟡 **Atenção** | Filtra por `credit_card_id` e `status`, ordenando por `period_end DESC`. Criar índice composto `(credit_card_id, status, period_end DESC)`. |
| `addInvoicePayment` | TX (Insert + Sum + Update) | N/A | ✅ Sim | ✅ `idx_inv_pay_invoice` | 🟢 **Excelente** | Executado dentro de `db.withTransactionAsync`, garantindo consistência financeira. |

---

## 4. Connection & PRAGMA Tuning

Atualmente, `src/db/database.ts` configura:
```typescript
await db.execAsync(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);
```

### Recomendações de PRAGMAs para Dispositivos Móveis:
| PRAGMA | Configuração Atual | Recomendado | Ganho de Performance |
| :--- | :--- | :--- | :--- |
| `journal_mode` | `WAL` | `WAL` | ✅ Já ativo. Permite leituras e escritas concorrentes sem travamento. |
| `foreign_keys` | `ON` | `ON` | ✅ Já ativo. Integridade referencial garantida. |
| `synchronous` | Padrão (`FULL`) | **`NORMAL`** | 🚀 **2× a 4× mais rápido** em inserts e updates. Em modo WAL, `NORMAL` é 100% seguro contra corrupção mesmo se o app fechar abruptamente. |
| `temp_store` | Padrão (`DEFAULT`/Disco) | **`MEMORY`** | 🚀 Evita I/O flash em ordenações temporárias (`ORDER BY`, `GROUP BY`) mantendo tabelas temp na RAM. |
| `cache_size` | Padrão (`-2000` / ~2MB) | **`-4000`** (~4MB) | 🚀 Mantém páginas do índice B-Tree quentes na memória cache do SQLite. |
| `mmap_size` | `0` (desativado) | **`30000000`** (~30MB) | 🚀 Permite I/O mapeado em memória pelo sistema operacional, reduzindo chamadas de sistema (syscalls). |

---

## 5. Stress-Test Estimation (Projeção de Escalabilidade)

Estimativa de tempo de execução e impacto na thread JavaScript do React Native (Hermes):

| Volume de Dados | Cenário de Uso | Carga sem Índices / Full `getAll()` | Carga com Índices Compostos + Query por Mês | Risco de UI Jank |
| :--- | :--- | :--- | :--- | :--- |
| **1.000 linhas** | ~1 a 2 anos de uso comum | ~12ms (invisível ao usuário) | **< 1ms** | 🟢 Nenhum |
| **10.000 linhas** | ~4 a 6 anos ou importação OFX/CSV | ~180ms + 6MB alocados na memória JS | **~2ms** | 🟡 Travamento perceptível na transição de telas se carregar todas de uma vez |
| **50.000 linhas** | Usuário avançado / contas múltiplas | **~1.200ms a 2.500ms** na inicialização do app (congelamento de tela) | **< 5ms** | 🔴 **Crítico**: Risco iminente de crash por Out-Of-Memory (OOM) no Android de entrada |

---

## 6. Plano de Ação & Migrations Recomendadas

### 6.1 Migration `v2_performance_indexes.ts`
Criar a migration `src/db/migrations/v2_performance_indexes.ts` com índices estratégicos:

```typescript
import { Migration } from './index';

export const v2_performance_indexes: Migration = {
  version: 2,
  description: 'Adiciona índices compostos de alta performance para transações e faturas',
  up: async (db) => {
    // 1. Índice composto cobrindo resumos mensais e agregações por classificação
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_tx_date_classification_amount 
      ON transactions(date, classification, amount);
    `);

    // 2. Índice composto cobrindo despesas por categoria
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_tx_date_category_amount 
      ON transactions(date, category_id, classification, amount);
    `);

    // 3. Índice para acelerar a busca direta pela expressão de mês
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_tx_month_expr 
      ON transactions(substr(date, 1, 7), classification);
    `);

    // 4. Índice composto para faturas de cartão de crédito (busca de fatura atual aberta)
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_invoices_card_status_end 
      ON credit_card_invoices(credit_card_id, status, period_end DESC);
    `);

    // 5. Índice para despesas fixas ativas ordenadas por dia de vencimento
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_fixed_expenses_active_due 
      ON fixed_expenses(active, due_day ASC);
    `);

    // 6. Índice para metas ordenadas por conclusão e data
    await db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_savings_goals_completed 
      ON savings_goals(is_completed, created_at DESC);
    `);
  },
};
```

### 6.2 Refatoração de Queries no `TransactionRepository`
1. **Substituir `date LIKE ?` por expressão correspondente ao índice**:
   ```sql
   -- Em vez de: WHERE date LIKE '2026-11%'
   -- Usar:
   WHERE substr(date, 1, 7) = ?
   -- Ou intervalo sargable:
   WHERE date >= '2026-11-01' AND date <= '2026-11-31'
   ```
2. **Eliminar o `OR` no `LEFT JOIN` de `getCategoryExpensesByMonth`**:
   Como a tabela `transactions` já armazena `category_id`, `category_name`, `category_color` e `category_icon` desnormalizados, o JOIN com `categories` é necessário apenas para recuperar o `budget_limit`. A junção deve ser direta por ID:
   ```sql
   SELECT
     t.category_name AS name,
     t.category_color AS color,
     t.category_icon AS icon,
     COALESCE(SUM(t.amount), 0) AS amount,
     MAX(c.budget_limit) AS budget_limit
   FROM transactions t
   LEFT JOIN categories c ON c.id = t.category_id
   WHERE substr(t.date, 1, 7) = ? AND t.classification != 'receita'
   GROUP BY t.category_id, t.category_name, t.category_color, t.category_icon
   ORDER BY amount DESC;
   ```

### 6.3 Estratégia de Paginação & Virtualização
- Atualmente, a tela de extrato recebe `selectedMonthTransactions`, que é filtrada em JavaScript sobre todas as transações carregadas no `FinancialContext`.
- **Estratégia Recomendada**:
  1. No boot, carregar do banco apenas as transações do **mês corrente** (`TransactionRepository.getByMonth(db, currentMonthKey)`).
  2. Ao alternar de mês no carrossel, carregar sob demanda aquele mês específico via SQLite.
  3. Para histórico completo ou busca global, utilizar o método existente `TransactionRepository.getAll(db, limit, offset)` ou busca por cursor baseada em `date < ? AND id < ? LIMIT 50`.
