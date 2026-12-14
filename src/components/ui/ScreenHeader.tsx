import React from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

// ─── Cabeçalho de tela ───────────────────────────────────────────────────────

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Mostra a seta de voltar */
  onBack?: () => void;
  /** Conteúdo à esquerda do título (ex.: logo). Ignorado quando há `onBack` */
  left?: React.ReactNode;
  /** Ações à direita (ícones, botões) */
  right?: React.ReactNode;
  /** Soma a área segura do topo (use em telas sem cabeçalho nativo) */
  safeTop?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  onBack,
  left,
  right,
  safeTop = false,
  style,
}) => {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, safeTop && { paddingTop: insets.top }, style]}>
      <View style={styles.headerRow}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
          >
            <Ionicons name="chevron-back" size={layout.iconLg} color={colors.textPrimary} />
          </TouchableOpacity>
        ) : (
          left
        )}

        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
};

// ─── Cabeçalho de seção ──────────────────────────────────────────────────────

export interface SectionHeaderProps {
  title: string;
  /** Texto do link à direita (ex.: "Ver tudo") */
  actionLabel?: string;
  onAction?: () => void;
  /** Substitui o link por conteúdo próprio */
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  actionLabel,
  onAction,
  right,
  style,
}) => (
  <View style={[styles.section, style]}>
    <Text style={styles.sectionTitle} numberOfLines={1} accessibilityRole="header">
      {title}
    </Text>
    {right ??
      (actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          style={styles.sectionAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.sectionActionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null)}
  </View>
);

// ─── Estilos ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.background,
    paddingHorizontal: layout.screenPadding,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.headerHeight,
    gap: spacing[6],
  },
  backButton: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    marginLeft: -spacing[6],
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {
    flex: 1,
  },
  title: {
    ...typography.text.screenTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: layout.touchTarget,
  },
  sectionTitle: {
    ...typography.text.sectionTitle,
    color: colors.textPrimary,
    flex: 1,
  },
  sectionAction: {
    minHeight: layout.touchTarget,
    justifyContent: 'center',
    paddingLeft: spacing[6],
  },
  sectionActionText: {
    ...typography.text.bodyStrong,
    color: colors.primaryLight,
  },
});
