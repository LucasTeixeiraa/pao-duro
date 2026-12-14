import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { SegmentedControl } from '../ui';
import { CoupleSummaryTab } from './CoupleSummaryTab';
import { SettlementCalculator } from './SettlementCalculator';

export type CoupleView = 'summary' | 'settlement';

const VIEWS = [
  { key: 'summary', label: 'Resumo', icon: 'pie-chart-outline', color: colors.coupleLight },
  { key: 'settlement', label: 'Cálculo do ajuste', icon: 'calculator-outline', color: colors.coupleLight },
] as const;

interface CoupleSectionProps {
  monthKey: string;
  /** Aba pedida por navegação (ex.: card do casal no Início) */
  requestedView?: CoupleView;
  /** Muda a cada pedido, para reabrir a mesma aba */
  requestToken?: string;
}

/**
 * Seção "A Dois" do Planejar, com abas internas: Resumo do mês e Cálculo do
 * ajuste (acertos por lote). Só deve ser renderizada com pareamento ativo.
 */
export const CoupleSection: React.FC<CoupleSectionProps> = ({ monthKey, requestedView, requestToken }) => {
  const partnerName = usePartnerName();
  const [view, setView] = useState<CoupleView>(requestedView ?? 'summary');
  // Novo pedido de navegação: troca a aba durante o render (sem efeito em cascata)
  const [seenToken, setSeenToken] = useState(requestToken);
  if (requestToken !== seenToken) {
    setSeenToken(requestToken);
    if (requestedView) setView(requestedView);
  }

  return (
    <>
      <View style={styles.tabs}>
        <SegmentedControl
          options={VIEWS}
          value={view}
          onChange={setView}
          accessibilityLabel="Abas de A Dois"
        />
      </View>
      {view === 'summary' ? (
        <CoupleSummaryTab
          monthKey={monthKey}
          partnerName={partnerName}
          onOpenCalculator={() => setView('settlement')}
        />
      ) : (
        <SettlementCalculator partnerName={partnerName} />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  tabs: {
    marginBottom: layout.cardGap / 2,
  },
});
