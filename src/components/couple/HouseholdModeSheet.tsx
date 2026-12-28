import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { HouseholdRepository } from '../../db/repositories';
import { HouseholdEarner } from '../../domain/household';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Chip, ModalSheet, MoneyText, SegmentedControl } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';

type Choice = 'solo' | 'split' | 'single_income';

const OPTIONS: { key: Choice; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string }[] = [
  {
    key: 'solo',
    icon: 'person-outline',
    title: 'Só eu',
    text: 'O app é só seu. Nada de divisão nas telas.',
  },
  {
    key: 'split',
    icon: 'people-outline',
    title: 'A dois, cada um com a sua renda',
    text: 'Vocês dividem os gastos em comum pela renda ou meio a meio e acertam as contas depois.',
  },
  {
    key: 'single_income',
    icon: 'home-outline',
    title: 'A dois, com uma renda só',
    text: 'O dinheiro da casa é um só: sem dívida nem acerto. Quem não tem renda também lança gastos.',
  },
];

interface HouseholdModeSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Abre a conexão entre os celulares (escolheu "a dois" sem estar conectado, ou quer desconectar) */
  onOpenPairing: () => void;
}

/** Ajustes › Como a casa funciona: só eu, dividir ou uma renda só. */
export const HouseholdModeSheet: React.FC<HouseholdModeSheetProps> = ({ visible, onClose, onOpenPairing }) => {
  const { db } = useDatabase();
  const { isSharedAccountActive, household, setHouseholdMode, setHouseAccount, activeAccounts, isPrivacyMode } =
    useFinancial();
  const partnerName = usePartnerName();
  const [choice, setChoice] = useState<Choice>(isSharedAccountActive ? household.mode : 'solo');
  const [earner, setEarner] = useState<HouseholdEarner>(household.earner);
  const [accountId, setAccountId] = useState<string | null>(household.accountId);
  const [pending, setPending] = useState({ count: 0, total: 0 });
  const [linkPending, setLinkPending] = useState(true);
  const [saving, setSaving] = useState(false);

  // Sem conexão ainda: mostra a escolha guardada, se houver
  useEffect(() => {
    if (!db) return;
    let alive = true;
    Promise.all([HouseholdRepository.getSaved(db), HouseholdRepository.getPendingHouseSpending(db)])
      .then(([saved, spending]) => {
        if (!alive) return;
        setPending(spending);
        setEarner(saved.earner);
      })
      .catch((err) => console.warn('[Casa] falha ao ler o modo', err));
    return () => {
      alive = false;
    };
  }, [db]);

  const single = choice === 'single_income';
  const iEarn = earner === 'me';
  const accountChanged = single && iEarn && accountId !== null && accountId !== household.accountId;
  const showPending = single && iEarn && accountId !== null && pending.count > 0;
  const wasSolo = !isSharedAccountActive;
  const modeChanged =
    choice !== (wasSolo ? 'solo' : household.mode) || (single && earner !== household.earner);
  const canSave = !saving && (modeChanged || accountChanged || (showPending && linkPending));

  const save = async () => {
    if (choice === 'solo') {
      onClose();
      if (isSharedAccountActive) onOpenPairing();
      return;
    }
    setSaving(true);
    try {
      if (modeChanged) await setHouseholdMode(choice, earner);
      if (single && iEarn && accountId && (accountChanged || showPending)) {
        await setHouseAccount(accountId, { linkPending: showPending && linkPending });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
      if (wasSolo) onOpenPairing();
    } catch (err) {
      Alert.alert('Não foi possível salvar', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Como a casa funciona"
      footer={
        <View style={styles.flex}>
          <Button
            label={
              choice === 'solo' && isSharedAccountActive
                ? 'Ir para desconectar'
                : choice !== 'solo' && wasSolo
                  ? 'Continuar e conectar'
                  : 'Salvar'
            }
            icon={choice !== 'solo' && wasSolo ? 'arrow-forward' : 'checkmark'}
            fullWidth
            loading={saving}
            disabled={!canSave}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <View style={styles.content}>
        {OPTIONS.map((option) => {
          const selected = option.key === choice;
          return (
            <TouchableOpacity
              key={option.key}
              style={[styles.option, selected && styles.optionSelected]}
              onPress={() => {
                void Haptics.selectionAsync();
                setChoice(option.key);
              }}
              activeOpacity={0.8}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${option.title}. ${option.text}`}
            >
              <Ionicons
                name={option.icon}
                size={layout.iconMd}
                color={selected ? colors.coupleLight : colors.textSecondary}
              />
              <View style={styles.flex}>
                <Text style={styles.title}>{option.title}</Text>
                <Text style={styles.caption}>{option.text}</Text>
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={layout.iconMd}
                color={selected ? colors.coupleLight : colors.textMuted}
              />
            </TouchableOpacity>
          );
        })}

        {choice === 'solo' && isSharedAccountActive ? (
          <Text style={styles.caption}>
            Para usar só você, desconecte o celular de {partnerName}. Nenhum lançamento é apagado.
          </Text>
        ) : null}

        {single ? (
          <>
            <View style={styles.block}>
              <Text style={styles.label}>Quem tem a renda?</Text>
              <SegmentedControl<HouseholdEarner>
                options={[
                  { key: 'me', label: 'Eu', color: colors.coupleLight },
                  { key: 'partner', label: wasSolo ? 'A outra pessoa' : partnerName, color: colors.coupleLight },
                ]}
                value={earner}
                onChange={setEarner}
                accessibilityLabel="Quem tem a renda"
              />
            </View>
            {iEarn ? (
              <View style={styles.block}>
                <Text style={styles.label}>Conta da casa</Text>
                <Text style={styles.caption}>
                  Quando {wasSolo ? 'a outra pessoa' : partnerName} gastar com a conta da casa, o valor sai daqui.
                </Text>
                <View style={styles.chips}>
                  {activeAccounts
                    .filter((a) => a.type !== 'investment')
                    .map((a) => (
                      <Chip
                        key={a.id}
                        label={a.name}
                        color={a.color}
                        dot
                        selected={a.id === accountId}
                        onPress={() => setAccountId(a.id)}
                      />
                    ))}
                </View>
                {showPending ? (
                  <View style={styles.row}>
                    <Text style={[styles.caption, styles.flex]}>
                      Descontar também {pending.count === 1 ? 'o gasto que já chegou' : `os ${pending.count} gastos que já chegaram`} (
                      <MoneyText value={pending.total} privacy={isPrivacyMode} />)
                    </Text>
                    <Switch
                      value={linkPending}
                      onValueChange={setLinkPending}
                      trackColor={{ false: colors.border, true: colors.coupleDark }}
                      thumbColor={linkPending ? colors.coupleLight : colors.textMuted}
                      accessibilityLabel="Descontar os gastos que já chegaram"
                    />
                  </View>
                ) : null}
              </View>
            ) : (
              <Text style={styles.caption}>
                Em cada gasto você diz se o dinheiro saiu da conta da casa ou do que você já tinha recebido. O Início passa
                a mostrar quanto resta do orçamento da casa.
              </Text>
            )}
          </>
        ) : null}

        {choice !== 'solo' && !wasSolo && modeChanged ? (
          <Text style={styles.caption}>
            Vale para os dois celulares depois de sincronizar. Gastos que já estavam divididos continuam no acerto.
          </Text>
        ) : null}
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing[6], paddingBottom: spacing[6] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: 64,
    padding: spacing[7],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionSelected: { borderColor: colors.couple, backgroundColor: colors.coupleSoft },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  label: { ...typography.text.caption, color: colors.textPrimary, fontWeight: typography.weight.bold },
  block: { gap: spacing[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6], minHeight: 48 },
});
