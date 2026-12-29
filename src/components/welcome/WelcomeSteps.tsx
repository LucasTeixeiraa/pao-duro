import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FirstRunForm } from '../../hooks/useFirstRun';
import { requestReminderResync } from '../../hooks/useReminderSync';
import { requestNotificationPermissions } from '../../services/notifications';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { EarnerChoice, HouseholdOptions } from '../couple/HouseholdOptions';
import { AppLogo, Button, Card, Chip, FieldRow, MoneyField, Switch, TextField } from '../ui';

interface StepProps {
  form: FirstRunForm;
  onFocus?: () => void;
}

export const StartStep: React.FC<StepProps & { onRestore: () => void }> = ({ form, onFocus, onRestore }) => (
  <View style={styles.step}>
    <View style={styles.logo}>
      <AppLogo size={72} />
    </View>
    <Text style={styles.text}>
      Anote seus gastos, veja quanto dá para gastar por dia e descubra onde economizar. Seus dados ficam só neste
      aparelho.
    </Text>
    <TextField
      label="Como podemos chamar você?"
      value={form.name}
      onChangeText={form.setName}
      onFocus={onFocus}
      placeholder="Seu nome (opcional)"
      maxLength={40}
    />
    <Card variant="default" padding="none">
      <FieldRow
        label="Já usa o Pão Duro?"
        value="Restaurar um backup"
        icon="cloud-download-outline"
        color={colors.info}
        onPress={onRestore}
      />
    </Card>
  </View>
);

export const HouseholdStep: React.FC<StepProps> = ({ form }) => (
  <View style={styles.step}>
    <HouseholdOptions choice={form.choice} onChange={form.setChoice} />
    {form.choice === 'single_income' ? (
      <EarnerChoice value={form.earner} onChange={form.setEarner} partnerLabel="A outra pessoa" />
    ) : null}
    {form.choice !== 'solo' ? (
      <Text style={styles.caption}>No fim, você conecta o aparelho da outra pessoa.</Text>
    ) : null}
  </View>
);

export const AccountsStep: React.FC<StepProps> = ({ form, onFocus }) => (
  <View style={styles.step}>
    {form.accounts.map((account) => (
      <Card key={account.key} variant="default" padding="md">
        <View style={styles.row}>
          <Text style={[styles.title, styles.flex, !account.used && { color: colors.textSecondary }]} numberOfLines={1}>
            {account.name || 'Nova conta'}
          </Text>
          <Switch
            value={account.used}
            onValueChange={(used) => form.updateAccount(account.key, { used })}
            trackColor={{ false: colors.border, true: colors.primaryDark }}
            thumbColor={account.used ? colors.primaryLight : colors.textMuted}
            accessibilityLabel={`Uso ${account.name || 'esta conta'}`}
          />
        </View>
        {account.used ? (
          <View style={styles.fields}>
            <TextField
              label="Nome"
              value={account.name}
              onChangeText={(name) => form.updateAccount(account.key, { name })}
              onFocus={onFocus}
              placeholder="Ex.: nome do banco"
              maxLength={40}
              style={styles.nameField}
            />
            <MoneyField
              label="Saldo de hoje"
              cents={account.balanceCents}
              onChangeCents={(balanceCents) => form.updateAccount(account.key, { balanceCents })}
              allowNegative
              style={styles.balanceField}
            />
          </View>
        ) : null}
      </Card>
    ))}
    <Button label="Outra conta" icon="add" variant="secondary" fullWidth onPress={form.addAccount} />
  </View>
);

export const PaymentsStep: React.FC<StepProps> = ({ form }) => (
  <View style={styles.step}>
    {form.methods.map((method) => (
      <Card key={method.id} variant="default" padding="md">
        <View style={styles.row}>
          <Ionicons
            name={method.icon as React.ComponentProps<typeof Ionicons>['name']}
            size={layout.iconMd}
            color={method.color}
          />
          <Text style={[styles.title, styles.flex]}>{method.name}</Text>
        </View>
        <View style={styles.chips}>
          {form.usedAccounts.map((account) => (
            <Chip
              key={account.key}
              label={account.name || 'Nova conta'}
              selected={form.paymentAccounts[method.id] === account.key}
              onPress={() => form.choosePaymentAccount(method.id, account.key)}
            />
          ))}
          <Chip
            label="Nenhuma"
            selected={form.paymentAccounts[method.id] === null}
            onPress={() => form.choosePaymentAccount(method.id, null)}
          />
        </View>
      </Card>
    ))}
    <Text style={styles.caption}>Compra no cartão de crédito vai para a fatura e não sai de nenhuma conta.</Text>
  </View>
);

export const NoticesStep: React.FC<{ onSetupBank: () => void }> = ({ onSetupBank }) => {
  const [reminders, setReminders] = useState<'idle' | 'on' | 'denied'>('idle');
  const enable = async () => {
    const granted = await requestNotificationPermissions();
    setReminders(granted ? 'on' : 'denied');
    if (granted) requestReminderResync();
  };
  return (
    <View style={styles.step}>
      <NoticeCard
        icon="alarm-outline"
        color={colors.warning}
        title="Contas e faturas a vencer"
        text="Um aviso de manhã no dia do vencimento, para você não pagar multa."
      >
        {reminders === 'on' ? (
          <Text style={styles.done}>Lembretes ligados</Text>
        ) : (
          <>
            <Button label="Ligar lembretes" icon="notifications-outline" variant="secondary" fullWidth onPress={enable} />
            {reminders === 'denied' ? (
              <Text style={styles.caption}>
                O Android não liberou. Dá para ligar depois nas configurações do celular.
              </Text>
            ) : null}
          </>
        )}
      </NoticeCard>
      <NoticeCard
        icon="flash-outline"
        color={colors.income}
        title="Lançar pelos avisos do banco"
        text="Quando chega um aviso de compra ou Pix, o app prepara o lançamento. Você só confirma."
      >
        <Button label="Concluir e configurar" icon="arrow-forward" variant="secondary" fullWidth onPress={onSetupBank} />
      </NoticeCard>
    </View>
  );
};

export const NoticeCard: React.FC<{
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  title: string;
  text: string;
  children: React.ReactNode;
}> = ({ icon, color, title, text, children }) => (
  <Card variant="default">
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: withAlpha(color, 0.16) }]}>
        <Ionicons name={icon} size={layout.iconMd} color={color} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.caption}>{text}</Text>
      </View>
    </View>
    <View style={styles.action}>{children}</View>
  </Card>
);

const styles = StyleSheet.create({
  step: { gap: layout.cardGap },
  flex: { flex: 1 },
  logo: { alignItems: 'center', paddingVertical: spacing[8] },
  text: { ...typography.text.body, color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6], minHeight: 36 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  done: { ...typography.text.body, color: colors.income },
  fields: { flexDirection: 'row', gap: spacing[6], marginTop: spacing[5] },
  nameField: { flex: 2 },
  balanceField: { flex: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4], marginTop: spacing[5] },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { marginTop: spacing[6], gap: spacing[4] },
});
