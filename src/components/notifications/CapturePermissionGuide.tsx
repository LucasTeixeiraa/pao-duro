import React from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { openPermissionSettings } from '../../../modules/notification-capture';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card } from '../ui';

interface Step {
  title: string;
  description: string;
}

/** Android 13 (API 33) em diante bloqueia o acesso a notificações de APKs instalados fora da loja. */
const RESTRICTED_SETTINGS = Platform.OS === 'android' && Number(Platform.Version) >= 33;

const STEPS: Step[] = [
  {
    title: 'Abra o acesso a notificações',
    description: 'Toque em "Abrir permissão", encontre o Pão Duro na lista e ligue a chave.',
  },
  ...(RESTRICTED_SETTINGS
    ? [
        {
          title: 'Chave cinza ou "Configuração restrita"?',
          description:
            'O Android bloqueia apps instalados fora da Play Store. Toque em "Informações do app", ' +
            'abra o menu ⋮ no canto de cima e escolha "Permitir configurações restritas". ' +
            'Confirme com a sua senha ou digital e volte ao passo 1.',
        },
      ]
    : []),
  {
    title: 'Volte para cá',
    description:
      'Os avisos dos bancos passam a cair nesta fila. Nada sai do aparelho e nada é lançado sem você aprovar.',
  },
];

/** Passo a passo para conceder a leitura de notificações (inclusive as "Configurações restritas"). */
export const CapturePermissionGuide: React.FC = () => (
  <Card variant="default" style={styles.card}>
    <Text style={styles.title}>Permita a leitura das notificações</Text>
    <Text style={styles.intro}>
      O Pão Duro lê só os avisos do Nubank, Itaú, Swile, Banco do Brasil, Caixa, BTG e das carteiras
      Samsung e Google. Os outros apps são ignorados.
    </Text>
    {STEPS.map((step, index) => (
      <View key={step.title} style={styles.step}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{index + 1}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepText}>{step.description}</Text>
        </View>
      </View>
    ))}
    <View style={styles.actions}>
      <Button label="Abrir permissão" icon="notifications-outline" fullWidth onPress={openPermissionSettings} />
      {RESTRICTED_SETTINGS ? (
        <Button
          label="Informações do app"
          icon="information-circle-outline"
          variant="secondary"
          fullWidth
          onPress={() => Linking.openSettings()}
        />
      ) : null}
    </View>
  </Card>
);

const styles = StyleSheet.create({
  card: {
    gap: spacing[6],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  intro: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  step: {
    flexDirection: 'row',
    gap: spacing[5],
    alignItems: 'flex-start',
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.16),
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...typography.text.caption,
    color: colors.primaryLight,
    fontWeight: typography.weight.bold,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: spacing[1],
  },
  stepTitle: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
  },
  stepText: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  actions: {
    gap: spacing[4],
    marginTop: spacing[2],
  },
});
