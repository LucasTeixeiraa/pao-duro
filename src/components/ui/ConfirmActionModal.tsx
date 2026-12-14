import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, withAlpha } from '../../theme/colors';
import { Button } from './Button';
import { ModalSheet } from './ModalSheet';

export interface ConfirmActionModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  accountingEffect?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  variant?: 'danger' | 'warning';
  isLoading?: boolean;
  /** Segunda opção de confirmação (ex.: "Excluir toda a série"), mostrada acima dos botões */
  secondaryLabel?: string;
  onSecondary?: () => void | Promise<void>;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  visible,
  onClose,
  onConfirm,
  title,
  description,
  accountingEffect,
  confirmLabel = 'Confirmar Exclusão',
  cancelLabel = 'Cancelar',
  icon = 'trash-outline',
  variant = 'danger',
  isLoading = false,
  secondaryLabel,
  onSecondary,
}) => {
  useEffect(() => {
    if (visible) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  }, [visible]);

  const isDanger = variant === 'danger';
  const iconColor = isDanger ? colors.expense : colors.vault;
  const iconBg = isDanger ? withAlpha(colors.danger, 0.12) : withAlpha(colors.brand, 0.12);

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title=""
      scrollable={false}
      contentStyle={styles.container}
    >
      <View style={styles.content}>
        <View style={[styles.iconContainer, { backgroundColor: iconBg }]}>
          <Ionicons name={icon} size={32} color={iconColor} />
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>

        {accountingEffect ? (
          <View style={styles.accountingCallout}>
            <Ionicons name="information-circle" size={18} color={colors.secondary} />
            <Text style={styles.accountingText}>{accountingEffect}</Text>
          </View>
        ) : null}

        {secondaryLabel && onSecondary ? (
          <View style={styles.secondaryWrapper}>
            <Button
              label={secondaryLabel}
              variant={isDanger ? 'danger' : 'primary'}
              onPress={onSecondary}
              disabled={isLoading}
            />
          </View>
        ) : null}

        <View style={styles.actions}>
          <View style={styles.buttonWrapper}>
            <Button
              label={cancelLabel}
              variant="secondary"
              onPress={onClose}
              disabled={isLoading}
            />
          </View>
          <View style={styles.buttonWrapper}>
            <Button
              label={confirmLabel}
              variant={isDanger ? 'danger' : 'primary'}
              onPress={onConfirm}
              loading={isLoading}
            />
          </View>
        </View>
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  content: {
    alignItems: 'center',
    paddingTop: 6,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 10,
  },
  accountingCallout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: withAlpha(colors.secondary, 0.1),
    borderColor: withAlpha(colors.secondary, 0.25),
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginBottom: 20,
    width: '100%',
  },
  accountingText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  buttonWrapper: {
    flex: 1,
  },
  secondaryWrapper: {
    width: '100%',
    marginBottom: 12,
  },
});

export default ConfirmActionModal;
