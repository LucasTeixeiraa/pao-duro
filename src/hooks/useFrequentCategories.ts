import { useEffect, useState } from 'react';
import { useDatabase } from '../db/DatabaseContext';
import { TransactionRepository } from '../db/repositories';
import { CategoryChoice, frequentChoices } from '../domain/categories/categoryChoices';
import { Category } from '../types';
import { getLocalDateISO } from '../utils/formatters';

const WINDOW_DAYS = 90;
const LIMIT = 6;

/** Categorias mais usadas nos últimos 90 dias, entre as que cabem no lançamento. Lê só com a folha aberta. */
export function useFrequentCategories(categories: Category[], enabled: boolean): CategoryChoice[] {
  const { db } = useDatabase();
  const [usage, setUsage] = useState<{ since: string; rows: { categoryId: string; subcategory: string | null; date: string }[] }>();

  useEffect(() => {
    if (!db || !enabled) return;
    let active = true;
    const start = new Date();
    start.setDate(start.getDate() - WINDOW_DAYS);
    const since = getLocalDateISO(start);
    TransactionRepository.listCategoryUsage(db, since)
      .then((rows) => {
        if (active) setUsage({ since, rows });
      })
      .catch((error) => console.warn('[categorias] falha ao ler as mais usadas:', error));
    return () => {
      active = false;
    };
  }, [db, enabled]);

  return usage ? frequentChoices(usage.rows, categories, usage.since, LIMIT) : [];
}
