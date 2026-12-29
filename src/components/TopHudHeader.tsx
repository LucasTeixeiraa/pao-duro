import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { isWeb } from '../constants/platform';
import { useFinancial } from '../context/FinancialContext';
import type { BackupKind } from '../domain/home/backupState';
import { useBackupState } from '../hooks/useBackupState';
import { colors } from '../theme/colors';
import { HeaderLogo } from './navigation/HeaderLogo';
import { IconButton, ScreenHeader } from './ui';

interface TopHudHeaderProps {
  title: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}

const BACKUP: Record<BackupKind, { icon: React.ComponentProps<typeof IconButton>['icon']; color: string }> = {
  // Na web o backup é um arquivo baixado, nunca a nuvem
  ok: { icon: isWeb ? 'save-outline' : 'cloud-done-outline', color: colors.primary },
  old: { icon: isWeb ? 'save-outline' : 'cloud-upload-outline', color: colors.warning },
  none: { icon: isWeb ? 'save-outline' : 'cloud-outline', color: colors.textMuted },
};

function backupLabel(kind: BackupKind, days: number | null): string {
  if (kind === 'none') return 'Nenhum backup feito. Toque para fazer';
  const when = days === 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`;
  return kind === 'ok' ? `Backup em dia, feito ${when}` : `Backup atrasado, feito ${when}. Toque para fazer outro`;
}

/**
 * Cabeçalho único das abas: logo, título e os mesmos três atalhos em todas
 * (backup com o estado real, ocultar valores e Ajustes).
 */
export const TopHudHeader: React.FC<TopHudHeaderProps> = ({ title, subtitle, style }) => {
  const router = useRouter();
  const { isPrivacyMode, togglePrivacyMode } = useFinancial();
  const backup = useBackupState();

  return (
    <ScreenHeader
      title={title}
      subtitle={subtitle}
      left={<HeaderLogo />}
      style={style}
      right={
        <>
          <IconButton
            icon={BACKUP[backup.kind].icon}
            color={BACKUP[backup.kind].color}
            onPress={() => router.push({ pathname: '/settings', params: { open: 'backup' } })}
            accessibilityLabel={backupLabel(backup.kind, backup.days)}
          />
          <IconButton
            icon={isPrivacyMode ? 'eye-off-outline' : 'eye-outline'}
            color={isPrivacyMode ? colors.primary : colors.textSecondary}
            onPress={() => void togglePrivacyMode()}
            accessibilityLabel={isPrivacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          />
          <IconButton
            icon="settings-outline"
            color={colors.textSecondary}
            onPress={() => router.push('/settings')}
            accessibilityLabel="Ajustes"
          />
        </>
      }
    />
  );
};

export default TopHudHeader;
