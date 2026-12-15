import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useFinancial } from '../context/FinancialContext';
import { directionOfClassification, findMatches } from '../domain/matching/findMatches';
import { toCents } from '../utils/currencyMath';
import { formatCurrency, getTodayDateTimeString } from '../utils/formatters';
import { clearReceiptDraft, useReceiptDraft } from './receiptDraftStore';
import type { useLaunchForm } from './useLaunchForm';

type LaunchForm = ReturnType<typeof useLaunchForm>;

/**
 * Aplica no Lançar o rascunho vindo de um comprovante e avisa quando ele
 * parece já ter sido lançado (motor único de casamento). Quem salva é o usuário.
 */
export function useReceiptPrefill(form: LaunchForm): void {
  const draft = useReceiptDraft();
  const { transactions } = useFinancial();
  const { selectClassification, setCents, setTitle, setDateTime } = form;

  useEffect(() => {
    if (!draft) return;
    clearReceiptDraft();
    selectClassification(draft.direction === 'entrada' ? 'receita' : 'despesa_variavel');
    setCents(draft.amountCents);
    if (draft.counterpart) setTitle(draft.counterpart);
    if (draft.date) {
      const time = draft.time ?? getTodayDateTimeString().slice(11, 16);
      setDateTime(`${draft.date}T${time}`);
    }

    const [match] = findMatches(
      {
        amountCents: draft.amountCents,
        date: draft.date ?? getTodayDateTimeString().slice(0, 10),
        direction: draft.direction,
        text: draft.counterpart,
      },
      transactions.map((tx) => ({
        id: tx.id,
        amountCents: toCents(Math.abs(tx.amount)),
        date: tx.date.slice(0, 10),
        direction: directionOfClassification(tx.classification),
        text: tx.title,
        externalId: tx.externalId ?? null,
      }))
    );
    const twin = match && transactions.find((tx) => tx.id === match.id);
    if (twin) {
      Alert.alert(
        'Parece que já está lançado',
        `"${twin.title}", ${formatCurrency(Math.abs(twin.amount))} em ${twin.date.slice(8, 10)}/${twin.date.slice(5, 7)}. Confira antes de salvar.`
      );
    }
  }, [draft, transactions, selectClassification, setCents, setTitle, setDateTime]);
}
