---
name: audit-sqlite-performance
description: >-
  Use this skill when the user asks to audit, optimize, or review the SQLite
  database performance, queries, or schema. Also triggered by phrases like
  "is my database slow", "optimize queries", "check indexes", "will it scale",
  "database performance", or "audit the DB". Inspects migration files,
  repository patterns, and query construction to identify performance
  bottlenecks and scalability risks for a local-first finance app.
---

# Audit SQLite Performance

Performs a systematic audit of the SQLite database layer — schema design, query
patterns, indexing strategy, and pagination — to ensure the app stays fast even
with years of financial transaction history.

---

## Context: Why This Matters

A personal finance app accumulates data linearly:
- ~30 transactions/month × 12 months × 5 years = **1,800 rows** (modest)
- Power users with auto-imports: **10,000–50,000 rows**
- With recurring/fixed expenses expanded: **100,000+ rows**

SQLite handles millions of rows easily **if indexed properly**. Without indexes,
queries degrade from <1ms to 500ms+, causing visible UI jank.

---

## Step-by-Step Instructions

### Phase 1: Locate Database Files (Low-Token Discovery)

```bash
# Find all database-related files
Get-ChildItem -Recurse -Path "src/db" -Filter "*.ts" | Select-Object -ExpandProperty FullName

# Find any raw SQL strings across the project
Select-String -Recurse -Path "src" -Include "*.ts","*.tsx" -Pattern "SELECT |INSERT |UPDATE |DELETE |CREATE " | Select-Object -First 40 Path,LineNumber,Line
```

### Phase 2: Audit the Schema

Read the migration files (e.g., `src/db/migrations/v1_initial.ts`) and extract:

#### 2.1 Table Structure Checklist

For each table, verify:

| Check | What to Look For | Risk if Missing |
|-------|-----------------|-----------------|
| **Primary Key** | `INTEGER PRIMARY KEY` (ideally `AUTOINCREMENT` or `WITHOUT ROWID` if UUID) | Slow lookups |
| **Indexes** | Indexes on columns used in `WHERE`, `ORDER BY`, `JOIN` | Full table scans |
| **Foreign Keys** | `REFERENCES` clauses + `PRAGMA foreign_keys = ON` | Orphaned records |
| **Column Types** | Appropriate affinity (`INTEGER` for dates as unix timestamps, not `TEXT`) | Sorting/comparison bugs |
| **NOT NULL** | Critical fields have `NOT NULL` constraints | Data integrity issues |

#### 2.2 Critical Indexes to Verify

For a finance app, these indexes are **mandatory** for performance:

```sql
-- Transactions table (most queried)
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date_category ON transactions(date, category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_payment_method ON transactions(payment_method_id);

-- If there's a credit card invoices flow
CREATE INDEX IF NOT EXISTS idx_transactions_card_month ON transactions(credit_card_id, invoice_month);
```

> [!WARNING]
> If the transactions table lacks a composite index on `(date, category_id)`,
> any "spending by category this month" query will do a full table scan — the
> single most common query in a finance app.

### Phase 3: Audit Query Patterns

Read each repository file in `src/db/repositories/`:

```bash
Get-ChildItem -Path "src/db/repositories" -Filter "*.ts" | Select-Object -ExpandProperty FullName
```

For each repository, evaluate:

#### 3.1 Pagination

- [ ] Does the transactions query use `LIMIT` + `OFFSET` or cursor-based pagination?
- [ ] If `OFFSET` is used, is there a warning that it degrades at high offsets?
  - **Recommendation**: Use cursor-based pagination with `WHERE date < ? ORDER BY date DESC LIMIT ?`
- [ ] Are list screens loading all records at once? (Look for queries without `LIMIT`)

#### 3.2 Query Efficiency

| Anti-Pattern | What to Grep For | Fix |
|-------------|-----------------|-----|
| `SELECT *` | `SELECT \*` | Select only needed columns |
| No `LIMIT` on list queries | `SELECT` without `LIMIT` | Add pagination |
| String concatenation in queries | Template literals with `${variable}` | Use parameterized queries `?` |
| `LIKE '%term%'` | `LIKE '%` | Use FTS5 for full-text search |
| Repeated queries in loops | `for.*await.*db` patterns | Batch into single query |
| N+1 queries | Loading related data in loops | Use `JOIN` or batch load |
| Date stored as text | `TEXT` type for dates | Use `INTEGER` (unix timestamp) |

#### 3.3 Aggregation Queries

Finance apps rely heavily on aggregations. Check for:

```bash
# Find SUM, COUNT, AVG queries
Select-String -Recurse -Path "src/db" -Include "*.ts" -Pattern "SUM\(|COUNT\(|AVG\(|GROUP BY" | Select-Object Path,LineNumber,Line
```

Evaluate:
- Are aggregations computed in SQL or in JavaScript? (SQL is 10–100× faster)
- Are there covering indexes for common aggregations?
- Could materialized views (summary tables) help for dashboard data?

### Phase 4: Audit Connection & Configuration

Read `src/db/database.ts` and check:

- [ ] **WAL mode**: Is `PRAGMA journal_mode = WAL` enabled? (Critical for
  concurrent reads during writes)
- [ ] **Foreign keys**: Is `PRAGMA foreign_keys = ON` set?
- [ ] **Connection pooling**: Is the connection properly managed (single instance)?
- [ ] **Synchronous mode**: `PRAGMA synchronous = NORMAL` is a good balance for
  local-first apps.

### Phase 5: Stress-Test Estimation

Calculate estimated query times for a mature dataset:

| Scenario | Rows | Without Index | With Index | Action Needed |
|----------|------|--------------|------------|---------------|
| Monthly transactions | 30-100 | <1ms | <1ms | ✅ OK |
| Yearly transactions | 360-1200 | ~5ms | <1ms | Check index |
| 5-year history | 1800-6000 | ~50ms | <1ms | Index required |
| Power user (imports) | 50,000+ | ~500ms+ 🔴 | <5ms | Index + pagination |

### Phase 6: Generate the Audit Report

```markdown
# SQLite Performance Audit — BudgetControl
> Generated on: {DATE}

## Risk Summary
| Risk Level | Count | Details |
|-----------|-------|---------|
| 🔴 Critical | ... | ... |
| 🟡 Warning | ... | ... |
| 🟢 OK | ... | ... |

## Schema Analysis
### Table: {name}
- Columns: {count}
- Indexes: {list or "⚠️ NONE"}
- Missing indexes: {recommendations}

## Query Patterns
### {Repository Name}
| Method | Query Type | Has LIMIT | Parameterized | Index Used | Verdict |
|--------|-----------|-----------|---------------|------------|---------|
| ...    | SELECT    | ✅/❌     | ✅/❌          | ✅/❌       | 🟢/🟡/🔴 |

## Recommended Migrations

### Migration: Add Performance Indexes
```sql
-- Priority: CRITICAL
{SQL statements for missing indexes}
```

### Migration: Optimize Date Storage
```sql
-- Priority: HIGH (if dates are stored as TEXT)
{migration SQL}
```

## Configuration Recommendations
| PRAGMA | Current | Recommended | Impact |
|--------|---------|-------------|--------|
| journal_mode | ... | WAL | Concurrent read/write |
| foreign_keys | ... | ON | Data integrity |
| synchronous | ... | NORMAL | Write performance |

## Pagination Strategy
{Current state and recommended approach}
```

> [!CAUTION]
> Always create new migration files for schema changes — never modify existing
> migrations that have already been applied to user devices.

### Phase 7: Validate

- Confirm all recommended indexes reference existing table and column names.
- Verify that suggested migrations follow the project's migration naming pattern.
- Ensure recommendations are compatible with `expo-sqlite` API.
