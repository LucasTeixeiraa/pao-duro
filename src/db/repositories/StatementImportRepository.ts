import { SQLiteDatabase } from 'expo-sqlite';
import { ParsedBankTransaction } from '../../utils/bankStatementParser';
import { CategoryRulesRepository } from './CategoryRulesRepository';
import { TransactionRepository } from './TransactionRepository';

/** Padrões do lote escolhidos na tela Importar Extrato. */
export interface StatementImportDefaults {
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  /** Extrato de cartão: as compras entram na fatura e não mexem em saldo de conta. */
  creditCardId?: string;
}

export interface StatementImportResult {
  importedCount: number;
  duplicateCount: number;
}

export const StatementImportRepository = {
  /**
   * Grava o lote inteiro numa única transação SQL: se qualquer linha falhar, nada fica
   * gravado (nem lançamentos, nem regras aprendidas). Linhas sem valor são ignoradas e
   * duplicadas (do banco ou do próprio arquivo) contam como duplicadas.
   */
  async importBatch(
    db: SQLiteDatabase,
    items: ParsedBankTransaction[],
    defaults: StatementImportDefaults
  ): Promise<StatementImportResult> {
    const existingHashes = await TransactionRepository.getAllImportHashes(db);
    const extRows = await db.getAllAsync<{ external_id: string }>(
      'SELECT external_id FROM transactions WHERE external_id IS NOT NULL'
    );
    const existingExternalIds = new Set(extRows.map((r) => r.external_id));
    const categoryRows = await db.getAllAsync<{ id: string; icon: string; color: string }>(
      'SELECT id, icon, color FROM categories'
    );
    const categoryLook = new Map(categoryRows.map((c) => [c.id, c]));
    const result: StatementImportResult = { importedCount: 0, duplicateCount: 0 };

    try {
      await db.withTransactionAsync(async () => {
        for (const item of items) {
          // Linhas sem valor (ex.: saldo informativo do banco) não viram lançamento
          if (!(item.amount > 0)) continue;
          if (existingHashes.has(item.importHash) || (item.externalId && existingExternalIds.has(item.externalId))) {
            result.duplicateCount++;
            continue;
          }

          const rule = await CategoryRulesRepository.match(db, item.title);
          const categoryId = rule?.categoryId || item.suggestedCategoryId || defaults.categoryId;
          const categoryName =
            rule?.categoryName || item.suggestedCategoryName || defaults.categoryName;
          const look = categoryLook.get(categoryId);
          const subcategory = rule?.subcategory || undefined;
          const paymentMethodId = rule?.paymentMethodId || defaults.paymentMethodId;
          const paymentMethodName = rule?.paymentMethodName || defaults.paymentMethodName;

          await TransactionRepository.insertWithinTransaction(
            db,
            {
              title: item.title,
              description: item.rawDescription,
              amount: item.amount,
              date: item.date,
              classification: item.classification,
              categoryId,
              categoryName,
              categoryIcon: look?.icon ?? defaults.categoryIcon,
              categoryColor: look?.color ?? defaults.categoryColor,
              subcategory,
              paymentMethodId,
              paymentMethodName,
              creditCardId: defaults.creditCardId,
              importHash: item.importHash,
              externalId: item.externalId,
            },
            { resolveAccount: false } // extrato é histórico: não mexe no saldo atual
          );

          await CategoryRulesRepository.learn(
            db,
            item.title,
            categoryId,
            categoryName,
            subcategory,
            paymentMethodId,
            paymentMethodName
          );

          existingHashes.add(item.importHash);
          if (item.externalId) existingExternalIds.add(item.externalId);
          result.importedCount++;
        }
      });
    } catch (err) {
      // O ROLLBACK desfez as regras aprendidas: o cache em memória não pode mantê-las
      CategoryRulesRepository.invalidateCache();
      throw err;
    }

    return result;
  },
};
