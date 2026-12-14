/**
 * Componente para geração e compartilhamento de relatório PDF mensal.
 * Usa expo-print e expo-sharing (SDK 58).
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { CategoryExpense, MonthlySummary, Transaction } from '../types';
import { formatCurrency, formatMonthYearBR } from '../utils/formatters';

// -------------------------
// HTML GENERATOR
// -------------------------

export function generateMonthlyReportHTML(
  summary: MonthlySummary,
  transactions: Transaction[],
  categoryExpenses: CategoryExpense[],
  periodLabel?: string
): string {
  const monthLabel = periodLabel || formatMonthYearBR(summary.monthKey);

  const transactionRows = transactions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => {
      // Ajuste de saldo tem valor com sinal; os demais são sempre positivos
      const isIncome =
        tx.classification === 'receita' || (tx.classification === 'ajuste_saldo' && tx.amount >= 0);
      const colorHex = isIncome ? '#059669' : '#DC2626';
      const sign = isIncome ? '+' : '-';
      const dateParts = tx.date.substring(0, 10).split('-');
      const dateFormatted =
        dateParts.length === 3
          ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`
          : tx.date.substring(0, 10);

      return `
        <tr>
          <td>${dateFormatted}</td>
          <td>${tx.title}</td>
          <td>${tx.categoryName}</td>
          <td>${tx.paymentMethodName ?? '—'}</td>
          <td style="color:${colorHex};font-weight:600;text-align:right;">${sign} ${formatCurrency(Math.abs(tx.amount))}</td>
        </tr>
      `;
    })
    .join('');

  const categoryRows = categoryExpenses
    .map(
      (cat) => `
      <tr>
        <td>
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:${cat.color};margin-right:6px;vertical-align:middle;"></span>
          ${cat.name}
        </td>
        <td style="text-align:right;">${formatCurrency(cat.amount)}</td>
        <td style="text-align:right;">${cat.percentage.toFixed(1)}%</td>
        ${
          cat.budgetLimit
            ? `<td style="text-align:right;">${formatCurrency(cat.budgetLimit)}</td>`
            : '<td style="text-align:right;color:#9CA3AF;">—</td>'
        }
        ${
          cat.budgetUsagePercent !== undefined
            ? `<td style="text-align:right;color:${cat.budgetUsagePercent >= 100 ? '#DC2626' : cat.budgetUsagePercent >= 85 ? '#D97706' : '#059669'};">${cat.budgetUsagePercent.toFixed(0)}%</td>`
            : '<td style="text-align:right;color:#9CA3AF;">—</td>'
        }
      </tr>
    `
    )
    .join('');

  const isPositive = summary.netBalance >= 0;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Relatório Financeiro — ${monthLabel}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
    font-size: 13px;
    color: #1F2937;
    background: #FFFFFF;
    padding: 32px;
    max-width: 900px;
    margin: 0 auto;
  }
  h1 { font-size: 22px; font-weight: 800; color: #111827; letter-spacing: -0.5px; }
  h2 { font-size: 15px; font-weight: 700; color: #374151; margin-bottom: 12px; margin-top: 28px; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #6366F1;
    padding-bottom: 16px;
    margin-bottom: 24px;
  }
  .header-brand { display: flex; align-items: center; gap: 10px; }
  .brand-icon {
    width: 36px; height: 36px; border-radius: 10px;
    background: #6366F1; display: flex; align-items: center; justify-content: center;
    color: white; font-weight: 800; font-size: 16px; line-height: 36px; text-align: center;
  }
  .brand-name { font-size: 18px; font-weight: 800; color: #111827; }
  .report-date { font-size: 12px; color: #6B7280; }
  .summary-grid {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
    margin-bottom: 8px;
  }
  .summary-card {
    border: 1px solid #E5E7EB; border-radius: 12px; padding: 16px;
    background: #F9FAFB;
  }
  .summary-label { font-size: 11px; font-weight: 600; color: #9CA3AF; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; }
  .summary-value { font-size: 20px; font-weight: 800; letter-spacing: -0.5px; }
  .color-income { color: #059669; }
  .color-expense { color: #DC2626; }
  .color-balance-pos { color: #2563EB; }
  .color-balance-neg { color: #DC2626; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th {
    background: #F3F4F6; text-align: left; padding: 8px 10px;
    font-size: 11px; font-weight: 700; color: #6B7280;
    text-transform: uppercase; letter-spacing: 0.5px;
    border-bottom: 1px solid #E5E7EB;
  }
  td { padding: 8px 10px; border-bottom: 1px solid #F3F4F6; vertical-align: middle; }
  tr:last-child td { border-bottom: none; }
  tr:nth-child(even) { background: #F9FAFB; }
  .footer {
    margin-top: 36px;
    padding-top: 16px;
    border-top: 1px solid #E5E7EB;
    font-size: 11px;
    color: #9CA3AF;
    display: flex;
    justify-content: space-between;
  }
  @media print {
    body { padding: 20px; }
    h2 { page-break-before: auto; }
    table { page-break-inside: avoid; }
  }
</style>
</head>
<body>

<div class="header">
  <div class="header-brand">
    <div class="brand-icon">B</div>
    <div>
      <div class="brand-name">Pão Duro</div>
      <div class="report-date">Relatório Financeiro — ${monthLabel}</div>
    </div>
  </div>
  <div class="report-date">Gerado em: ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
</div>

<div class="summary-grid">
  <div class="summary-card">
    <div class="summary-label">Receitas</div>
    <div class="summary-value color-income">${formatCurrency(summary.totalIncome)}</div>
  </div>
  <div class="summary-card">
    <div class="summary-label">Despesas</div>
    <div class="summary-value color-expense">${formatCurrency(summary.totalExpense)}</div>
  </div>
  <div class="summary-card">
    <div class="summary-label">Saldo Líquido</div>
    <div class="summary-value ${isPositive ? 'color-balance-pos' : 'color-balance-neg'}">${formatCurrency(summary.netBalance)}</div>
  </div>
</div>

<div class="summary-grid" style="margin-top:12px;">
  <div class="summary-card">
    <div class="summary-label">Despesas Fixas</div>
    <div class="summary-value" style="font-size:16px;color:#374151;">${formatCurrency(summary.fixedExpense)}</div>
  </div>
  <div class="summary-card">
    <div class="summary-label">Despesas Variáveis</div>
    <div class="summary-value" style="font-size:16px;color:#374151;">${formatCurrency(summary.variableExpense)}</div>
  </div>
  <div class="summary-card">
    <div class="summary-label">Saldo Projetado</div>
    <div class="summary-value" style="font-size:16px;color:${summary.projectedEndBalance >= 0 ? '#2563EB' : '#DC2626'};">${formatCurrency(summary.projectedEndBalance)}</div>
  </div>
</div>

${
  categoryExpenses.length > 0
    ? `<h2>Gastos por Categoria</h2>
<table>
  <thead>
    <tr>
      <th>Categoria</th>
      <th style="text-align:right;">Total</th>
      <th style="text-align:right;">% Despesas</th>
      <th style="text-align:right;">Orçamento</th>
      <th style="text-align:right;">Uso do Orçamento</th>
    </tr>
  </thead>
  <tbody>
    ${categoryRows}
  </tbody>
</table>`
    : ''
}

${
  transactions.length > 0
    ? `<h2>Transações do Período (${transactions.length} registros)</h2>
<table>
  <thead>
    <tr>
      <th>Data</th>
      <th>Descrição</th>
      <th>Categoria</th>
      <th>Forma de Pagamento</th>
      <th style="text-align:right;">Valor</th>
    </tr>
  </thead>
  <tbody>
    ${transactionRows}
  </tbody>
</table>`
    : '<p style="color:#9CA3AF;margin-top:20px;">Nenhuma transação registrada neste período.</p>'
}

<div class="footer">
  <span>Pão Duro — Relatório gerado automaticamente</span>
  <span>${monthLabel}</span>
</div>

</body>
</html>`;
}

// -------------------------
// SHARE / PRINT
// -------------------------

export async function printAndShareReport(html: string): Promise<void> {
  try {
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
    });

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Compartilhar Relatório Financeiro',
        UTI: 'com.adobe.pdf',
      });
    } else {
      Alert.alert(
        'PDF gerado',
        `O relatório foi salvo em:\n${uri}`,
        [{ text: 'OK' }]
      );
    }
  } catch (error) {
    console.error('[MonthlyReportPDF] Erro ao gerar/compartilhar PDF:', error);
    Alert.alert('Erro', 'Não foi possível gerar o relatório PDF. Tente novamente.');
  }
}

// -------------------------
// COMPONENT
// -------------------------

interface MonthlyReportPDFProps {
  summary: MonthlySummary;
  transactions: Transaction[];
  categoryExpenses: CategoryExpense[];
}

export const MonthlyReportPDF: React.FC<MonthlyReportPDFProps> = ({
  summary,
  transactions,
  categoryExpenses,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const html = generateMonthlyReportHTML(summary, transactions, categoryExpenses);
      await printAndShareReport(html);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handleGenerate}
      disabled={isGenerating}
      activeOpacity={0.75}
    >
      {isGenerating ? (
        <ActivityIndicator size="small" color={colors.onAccent} />
      ) : (
        <Ionicons name="document-text-outline" size={18} color={colors.onAccent} />
      )}
      <Text style={styles.buttonText}>
        {isGenerating ? 'Gerando PDF...' : 'Exportar PDF'}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 14,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
