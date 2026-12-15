import * as Haptics from 'expo-haptics';
import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { isVoiceInputAvailable, listen } from '../../modules/voice-input';
import { useFinancial } from '../context/FinancialContext';
import { parseVoiceLaunch } from '../domain/voice/parseVoiceLaunch';
import type { LaunchForm } from './useLaunchForm';

const available = isVoiceInputAvailable();

/**
 * "Falar lançamento": ditado do sistema (offline quando possível) → frase →
 * formulário preenchido. Nunca salva sozinho: o usuário confere e toca em Salvar.
 */
export function useVoiceLaunch(form: LaunchForm) {
  const { categories, paymentMethods } = useFinancial();
  const busy = useRef(false);
  const { selectClassification, selectCategory, setSelectedSubcategory, selectPaymentMethod, setTitle, setCents } = form;

  const speak = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const spoken = await listen('Ex.: "gastei 45 no mercado no débito"');
      if (!spoken) return;
      const draft = parseVoiceLaunch(spoken, { categories, paymentMethods });
      if (!draft) {
        Alert.alert('Não entendi o valor', `Ouvi "${spoken}". Diga o valor em reais, como "gastei 45 no mercado".`);
        return;
      }
      void Haptics.selectionAsync();
      selectClassification(draft.direction === 'entrada' ? 'receita' : 'despesa_variavel');
      const category = categories.find((c) => c.id === draft.categoryId);
      if (category) {
        selectCategory(category);
        if (draft.subcategory) setSelectedSubcategory(draft.subcategory);
      }
      if (draft.paymentMethodId) selectPaymentMethod(draft.paymentMethodId);
      if (draft.title) setTitle(draft.title);
      setCents(draft.amountCents);
    } catch {
      Alert.alert('Ditado indisponível', 'O reconhecimento de fala do Android não abriu. Lance à mão.');
    } finally {
      busy.current = false;
    }
  }, [categories, paymentMethods, selectClassification, selectCategory, setSelectedSubcategory, selectPaymentMethod, setTitle, setCents]);

  return { available, speak };
}
