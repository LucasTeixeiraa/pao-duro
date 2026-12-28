import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { SegmentedControl } from '../ui';
import { CoupleSummaryTab } from './CoupleSummaryTab';
import { HouseSummaryTab } from './HouseSummaryTab';
import { SettlementCalculator } from './SettlementCalculator';

export type CoupleView = 'summary' | 'settlement';

const VIEWS = [
  { key: 'summary', label: 'Resumo', icon: 'pie-chart-outline', color: colors.coupleLight },
  { key: 'settlement', label: 'Cálculo do ajuste', icon: 'calculator-outline', color: colors.coupleLight },
] as const;
const HOUSE_VIEWS = [
  { key: 'summary', label: 'Casa', icon: 'home-outline', color: colors.coupleLight },
  { key: 'settlement', label: 'Acertos antigos', icon: 'time-outline', color: colors.coupleLight },
] as const;

interface CoupleSectionProps {
  monthKey: string;
  /** Aba pedida por navegação (ex.: card do casal no Início) */
  requestedView?: CoupleView;
  /** Muda a cada pedido, para reabrir a mesma aba */
  requestToken?: string;
}

/**
 * Seção "A Dois" do Planejar. Cada um com a sua renda: Resumo do mês e Cálculo do ajuste
 * (acertos por lote). Uma renda só: orçamento e gastos da casa, sem acerto. Só deve ser
 * renderizada com pareamento ativo.
 */
export const CoupleSection: React.FC<CoupleSectionProps> = ({ monthKey, requestedView, requestToken }) => {
  const partnerName = usePartnerName();
  const { isSingleIncome, closures, getOpenSharedTransactions } = useFinancial();
  // Com uma renda só não há acerto: a aba fica só enquanto houver acertos antigos para ver ou fechar
  const [openSplits, setOpenSplits] = useState(0);
  useEffect(() => {
    if (!isSingleIncome) return;
    let alive = true;
    getOpenSharedTransactions()
      .then((list) => {
        if (alive) setOpenSplits(list.length);
      })
      .catch((err) => console.warn('[Casal] falha ao ler os gastos em aberto', err));
    return () => {
      alive = false;
    };
  }, [isSingleIncome, getOpenSharedTransactions, closures]);
  const hasSettlements = openSplits > 0 || closures.some((c) => c.kind === 'couple_settlement');
  const showTabs = !isSingleIncome || hasSettlements;
  const [view, setView] = useState<CoupleView>(requestedView ?? 'summary');
  // Novo pedido de navegação: troca a aba durante o render (sem efeito em cascata)
  const [seenToken, setSeenToken] = useState(requestToken);
  if (requestToken !== seenToken) {
    setSeenToken(requestToken);
    if (requestedView) setView(requestedView);
  }

  return (
    <>
      {showTabs ? (
        <View style={styles.tabs}>
          <SegmentedControl
            options={isSingleIncome ? HOUSE_VIEWS : VIEWS}
            value={view}
            onChange={setView}
            accessibilityLabel="Abas de A Dois"
          />
        </View>
      ) : null}
      {showTabs && view === 'settlement' ? (
        <SettlementCalculator partnerName={partnerName} />
      ) : isSingleIncome ? (
        <HouseSummaryTab monthKey={monthKey} partnerName={partnerName} />
      ) : (
        <CoupleSummaryTab
          monthKey={monthKey}
          partnerName={partnerName}
          onOpenCalculator={() => setView('settlement')}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  tabs: {
    marginBottom: layout.cardGap / 2,
  },
});
