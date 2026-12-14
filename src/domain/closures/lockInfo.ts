import { Closure, ClosureOrigin } from './types';

/** '2026-11-02'..'2026-11-24' → "02/11 a 24/11/2026" (ano repetido só se mudar). */
export function formatClosurePeriod(start: string, end: string): string {
  const [ys, ms, ds] = start.slice(0, 10).split('-');
  const [ye, me, de] = end.slice(0, 10).split('-');
  if (start === end) return `${de}/${me}/${ye}`;
  return ys === ye ? `${ds}/${ms} a ${de}/${me}/${ye}` : `${ds}/${ms}/${ys} a ${de}/${me}/${ye}`;
}

export type TransactionLockKind =
  /** Gasto já acertado: valor, data, conta e divisão travados */
  | 'settled'
  /** O próprio lançamento do acerto: não edita nem exclui pelo Extrato */
  | 'settlement_transfer'
  /** Mês fechado: só aviso, edição liberada */
  | 'month_closed';

export interface TransactionLockInfo {
  kind: TransactionLockKind;
  closureId: string;
  /** null quando o lote ainda não chegou aqui (sync pendente) */
  periodLabel: string | null;
  origin: ClosureOrigin;
  /** Trava de verdade (false = só informativo) */
  blocking: boolean;
  message: string;
  /** Texto do aviso ao tentar excluir (sem falar do que continua editável) */
  deleteMessage: string;
}

export const UNDO_PATH = 'A Dois › Cálculo do ajuste';

const periodOf = (c: Closure | undefined) => (c ? formatClosurePeriod(c.periodStart, c.periodEnd) : null);
const withPeriod = (label: string | null) => (label ? ` (${label})` : '');

/** Por que um lançamento está travado ou marcado, com texto pronto para a tela. */
export function describeTransactionLock(
  tx: { id: string; settlementId?: string | null; closureId?: string | null },
  closures: Closure[]
): TransactionLockInfo | null {
  if (tx.settlementId) {
    const c = closures.find((x) => x.id === tx.settlementId);
    const label = periodOf(c);
    return {
      kind: 'settled',
      closureId: tx.settlementId,
      periodLabel: label,
      origin: c?.snapshot?.origin ?? 'me',
      blocking: true,
      message:
        `Este gasto já entrou no acerto do casal${withPeriod(label)}. Valor, data, conta e divisão ficam travados; ` +
        `para mudar, desfaça o acerto em ${UNDO_PATH}. Descrição e categoria continuam editáveis.`,
      deleteMessage:
        `Este gasto já entrou no acerto do casal${withPeriod(label)}. Excluí-lo mudaria um acerto já feito; ` +
        `para excluir, desfaça antes o acerto em ${UNDO_PATH}.`,
    };
  }

  const transferOf = closures.find((c) => c.status === 'confirmed' && c.transferTransactionId === tx.id);
  if (transferOf) {
    const label = periodOf(transferOf);
    const origin = transferOf.snapshot?.origin ?? 'me';
    const message =
      origin === 'partner'
        ? `Este lançamento registra o seu lado do acerto do casal${withPeriod(label)}. Para mudar ou excluir, desfaça o registro em ${UNDO_PATH}.`
        : `Este lançamento é o acerto do casal${withPeriod(label)}. Para mudar ou excluir, desfaça o acerto em ${UNDO_PATH}.`;
    return {
      kind: 'settlement_transfer',
      closureId: transferOf.id,
      periodLabel: label,
      origin,
      blocking: true,
      message,
      deleteMessage: message,
    };
  }

  if (tx.closureId) {
    const c = closures.find((x) => x.id === tx.closureId && x.status === 'confirmed');
    if (!c) return null;
    const label = periodOf(c);
    return {
      kind: 'month_closed',
      closureId: c.id,
      periodLabel: label,
      origin: c.snapshot?.origin ?? 'me',
      blocking: false,
      message: `Este lançamento faz parte de um mês já fechado${withPeriod(label)}. Você pode editar, mas o resumo do fechamento não é refeito.`,
      deleteMessage: `Este lançamento faz parte de um mês já fechado${withPeriod(label)}. Dá para excluir, mas o resumo do fechamento não é refeito.`,
    };
  }
  return null;
}
