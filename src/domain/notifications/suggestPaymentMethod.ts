import { isCreditMethodName } from '../../utils/billing';
import { normalizeText } from '../../utils/text';
import { InboxItem } from './types';

/** Forma de pagamento como a sugestão a enxerga, na ordem do usuário. */
export interface PaymentMethodLink {
  id: string;
  name: string;
  accountId: string | null;
}

const VOUCHER_WORDS = ['voucher', 'vale', 'refeicao', 'alimentacao'];

/**
 * Forma de pagamento de um aviso do banco: o texto diz se foi crédito, débito,
 * Pix ou vale; a conta identificada desempata. Na dúvida fica sem sugestão.
 */
export function suggestPaymentMethod(
  item: Pick<InboxItem, 'intent' | 'modality' | 'accountId' | 'creditCardId'>,
  methods: PaymentMethodLink[]
): string | null {
  if (item.intent === 'transferencia_propria' || item.intent === 'pagamento_fatura') return null;
  if (item.creditCardId || item.modality === 'credito') {
    return item.intent === 'entrada' ? null : (methods.find((m) => isCreditMethodName(m.name))?.id ?? null);
  }

  const cashMethods = methods.filter((m) => !isCreditMethodName(m.name));
  const linked = item.accountId ? cashMethods.filter((m) => m.accountId === item.accountId) : [];
  const byName = (words: string[]) => {
    const has = (m: PaymentMethodLink) => words.some((w) => normalizeText(m.name).includes(w));
    return linked.find(has) ?? cashMethods.find(has);
  };
  const onlyLinked = linked.length === 1 ? linked[0] : undefined;

  if (item.intent === 'saida_pix_ted' || item.intent === 'entrada') return (byName(['pix']) ?? onlyLinked)?.id ?? null;
  if (item.modality === 'debito') return (byName(['debito']) ?? onlyLinked)?.id ?? null;
  if (item.modality === 'voucher') return (onlyLinked ?? byName(VOUCHER_WORDS))?.id ?? null;
  return onlyLinked?.id ?? null;
}
