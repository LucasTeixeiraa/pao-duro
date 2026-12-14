import * as Print from 'expo-print';
import { SQLiteDatabase } from 'expo-sqlite';
import { generateMonthlyReportHTML } from '../components/MonthlyReportPDF';
import { exportDatabaseToBackupJSON } from '../db/backupRestore';
import { AppSettingsRepository, SETTING_KEYS, TransactionRepository } from '../db/repositories';
import { MonthlySummary } from '../types';
import { formatMonthYearBR, getCurrentMonthKey, getMonthRange, getPreviousMonthKey } from '../utils/formatters';
import { GoogleDriveService } from './googleDriveService';

export type MonthlyReportResult =
  | { status: 'done'; monthKey: string; fileName: string }
  | { status: 'skipped'; reason: 'already_exported' | 'no_drive' | 'no_data' };

/** Nome do PDF no Drive: um arquivo por mês (reenviar o mesmo mês substitui). */
export const monthlyReportFileName = (monthKey: string) => `pao-duro-relatorio-${monthKey}.pdf`;

async function buildMonthSummary(db: SQLiteDatabase, monthKey: string): Promise<MonthlySummary> {
  const range = getMonthRange(monthKey);
  const prev = getMonthRange(getPreviousMonthKey(monthKey));
  const [summary, prevSummary] = await Promise.all([
    TransactionRepository.getSummaryByRange(db, range.startDate, range.endDate),
    TransactionRepository.getSummaryByRange(db, prev.startDate, prev.endDate),
  ]);
  const change =
    prevSummary.totalExpense > 0
      ? ((summary.totalExpense - prevSummary.totalExpense) / prevSummary.totalExpense) * 100
      : 0;
  return {
    totalIncome: summary.totalIncome,
    totalExpense: summary.totalExpense,
    fixedExpense: summary.fixedExpense,
    variableExpense: summary.variableExpense,
    netBalance: summary.netBalance,
    monthKey,
    // Mês fechado: o saldo projetado é o próprio resultado
    projectedEndBalance: summary.netBalance,
    previousMonthExpense: prevSummary.totalExpense,
    expenseChangePercentage: change,
  };
}

/**
 * Relatório do mês anterior no Drive, uma vez por mês: na primeira abertura a partir
 * do dia 1º, se ainda não foi enviado e o Google Drive estiver conectado, gera o PDF
 * consolidado (mesmo do botão "Relatório em PDF") e envia para a pasta visível do app
 * junto com o backup JSON atualizado. Falhas não marcam o mês: tenta de novo na
 * próxima abertura (ex.: token do Drive expirado).
 */
export async function runMonthlyReportIfDue(
  db: SQLiteDatabase,
  now: Date = new Date()
): Promise<MonthlyReportResult> {
  const monthKey = getPreviousMonthKey(getCurrentMonthKey());
  const exported = await AppSettingsRepository.get(db, SETTING_KEYS.monthlyReportExportedMonth);
  if (exported !== null && exported >= monthKey) {
    return { status: 'skipped', reason: 'already_exported' };
  }

  const token = await GoogleDriveService.getAccessToken(db);
  if (!token) return { status: 'skipped', reason: 'no_drive' };

  const range = getMonthRange(monthKey);
  const [summary, transactions, categoryExpenses] = await Promise.all([
    buildMonthSummary(db, monthKey),
    TransactionRepository.getByRange(db, range.startDate, range.endDate),
    TransactionRepository.getCategoryExpensesByRange(db, range.startDate, range.endDate),
  ]);
  if (transactions.length === 0) {
    // Mês sem movimento: nada a relatar, não pergunta de novo
    await AppSettingsRepository.set(db, SETTING_KEYS.monthlyReportExportedMonth, monthKey);
    return { status: 'skipped', reason: 'no_data' };
  }

  const html = generateMonthlyReportHTML(summary, transactions, categoryExpenses, formatMonthYearBR(monthKey));
  const pdf = await Print.printToFileAsync({ html, base64: true });
  if (!pdf.base64) throw new Error('O PDF do relatório veio vazio.');

  const fileName = monthlyReportFileName(monthKey);
  await GoogleDriveService.uploadBinaryFile(db, token, fileName, 'application/pdf', pdf.base64);
  await GoogleDriveService.uploadBackup(db, token, await exportDatabaseToBackupJSON(db));

  await AppSettingsRepository.set(db, SETTING_KEYS.monthlyReportExportedMonth, monthKey);
  await AppSettingsRepository.set(db, 'monthly_report_exported_at', now.toISOString());
  return { status: 'done', monthKey, fileName };
}
