import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { CoupleSyncMetadata, CoupleSyncService } from '../../services/coupleSyncService';
import { colors } from '../../theme/colors';
import { CouplePairingSheet } from '../couple/CouplePairingSheet';
import { HouseholdModeSheet } from '../couple/HouseholdModeSheet';
import { InfoHelpButton, InfoHelpPresets } from '../ui';
import { SettingsGroup, SettingsRow } from './SettingsRow';

export type CoupleSheet = 'house' | 'pairing' | null;

interface CoupleSettingsGroupProps {
  sheet: CoupleSheet;
  onOpenSheet: (sheet: CoupleSheet) => void;
}

/** Ajustes › A dois: como a casa funciona, conexão entre os celulares e regras de divisão. */
export const CoupleSettingsGroup: React.FC<CoupleSettingsGroupProps> = ({ sheet, onOpenSheet }) => {
  const router = useRouter();
  const { db } = useDatabase();
  const { household, isSharedAccountActive, isSingleIncome, refreshSharedAccountStatus } = useFinancial();
  const [meta, setMeta] = useState<CoupleSyncMetadata | null>(null);

  useEffect(() => {
    if (!db) return;
    let alive = true;
    CoupleSyncService.getSyncMetadata(db)
      .then((next) => {
        if (alive) setMeta(next);
      })
      .catch((err: unknown) => console.warn('[Ajustes] falha ao ler a conexão do casal', err));
    return () => {
      alive = false;
    };
    // Relida ao abrir e fechar as folhas, que mudam a conexão
  }, [db, sheet]);

  const close = useCallback(() => {
    onOpenSheet(null);
    void refreshSharedAccountStatus();
  }, [onOpenSheet, refreshSharedAccountStatus]);

  const partner = meta?.partnerName?.trim() || 'a outra pessoa';
  const mode = !isSharedAccountActive
    ? 'Só eu, sem divisão'
    : !isSingleIncome
      ? 'A dois, cada um com a sua renda'
      : household.earner === 'me'
        ? 'A dois, com a sua renda'
        : `A dois, com a renda de ${partner}`;

  return (
    <>
      <SettingsGroup title="A dois" right={<InfoHelpButton {...InfoHelpPresets.coupleSync} />}>
        <SettingsRow
          icon="home-outline"
          color={colors.couple}
          label="Como a casa funciona"
          description={mode}
          onPress={() => onOpenSheet('house')}
          divider
        />
        <SettingsRow
          icon="phone-portrait-outline"
          color={colors.couple}
          label="Celular da outra pessoa"
          description={isSharedAccountActive ? `Conectado com ${partner}` : 'Criar ou ler um convite para conectar'}
          badge={isSharedAccountActive ? 'Conectado' : undefined}
          badgeColor={colors.income}
          onPress={() => onOpenSheet('pairing')}
          divider={isSharedAccountActive && !isSingleIncome}
        />
        {isSharedAccountActive && !isSingleIncome ? (
          <SettingsRow
            icon="git-branch-outline"
            color={colors.couple}
            label="Regras de divisão"
            description="Percentual próprio por categoria"
            onPress={() => router.push('/split-rules')}
          />
        ) : null}
      </SettingsGroup>

      <HouseholdModeSheet
        key={`house-${sheet === 'house' ? 'open' : 'closed'}-${isSharedAccountActive ? household.updatedAt ?? 'on' : 'off'}`}
        visible={sheet === 'house'}
        onClose={close}
        onOpenPairing={() => onOpenSheet('pairing')}
      />
      <CouplePairingSheet
        visible={sheet === 'pairing'}
        onClose={close}
        onChanged={() => void refreshSharedAccountStatus()}
      />
    </>
  );
};
