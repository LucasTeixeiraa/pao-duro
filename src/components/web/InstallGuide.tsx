import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { InstallWay } from '../../services/webApp';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card, CardDivider } from '../ui';

interface Step {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  caption?: string;
}

const APPLE_STEPS: Step[] = [
  {
    icon: 'share-outline',
    title: 'Toque em Compartilhar',
    caption: 'O quadrado com a seta para cima. Se ele não aparecer, toque antes nos três pontinhos.',
  },
  { icon: 'add-circle-outline', title: 'Escolha Adicionar à Tela de Início' },
  { icon: 'phone-portrait-outline', title: 'Abra o Pão Duro pelo ícone novo', caption: 'E comece a usar por lá.' },
];
const MENU_STEPS: Step[] = [
  {
    icon: 'ellipsis-vertical',
    title: 'Abra o menu do navegador',
    caption: 'No Safari do Mac, é o menu Arquivo.',
  },
  {
    icon: 'download-outline',
    title: 'Escolha Instalar ou Adicionar à tela de início',
    caption: 'No Mac, Adicionar ao Dock. Se não houver essa opção, abra o site no Chrome ou no Edge.',
  },
];

/** Passo a passo para instalar onde o navegador não mostra um convite próprio. */
export const InstallGuide: React.FC<{ way: InstallWay }> = ({ way }) => {
  const [copied, setCopied] = useState(false);
  if (way === 'inside-app') {
    return (
      <Card variant="default" style={styles.other}>
        <Text style={styles.title}>Abra no Safari</Text>
        <Text style={styles.caption}>
          Esta página está dentro de outro app, que não deixa instalar. Copie o endereço e abra no Safari.
        </Text>
        <Button
          label={copied ? 'Endereço copiado' : 'Copiar endereço'}
          icon={copied ? 'checkmark' : 'copy-outline'}
          variant="secondary"
          fullWidth
          onPress={async () => {
            await Clipboard.setStringAsync(window.location.href);
            setCopied(true);
          }}
        />
      </Card>
    );
  }
  const steps = way === 'apple' ? APPLE_STEPS : MENU_STEPS;
  return (
    <Card variant="default" padding="none">
      {steps.map((step, index) => (
        <React.Fragment key={step.title}>
          {index > 0 ? <CardDivider /> : null}
          <View style={styles.row} accessible accessibilityLabel={`Passo ${index + 1}. ${step.title}. ${step.caption ?? ''}`}>
            <View style={styles.icon}>
              <Ionicons name={step.icon} size={layout.iconMd} color={colors.primary} />
            </View>
            <View style={styles.texts}>
              <Text style={styles.title}>{`${index + 1}. ${step.title}`}</Text>
              {step.caption ? <Text style={styles.caption}>{step.caption}</Text> : null}
            </View>
          </View>
        </React.Fragment>
      ))}
    </Card>
  );
};

const styles = StyleSheet.create({
  other: { gap: spacing[5] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[6],
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  texts: { flex: 1, gap: spacing[1] },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
