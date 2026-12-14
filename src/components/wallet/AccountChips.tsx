import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme/spacing';
import { Account } from '../../types';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Chip, Field } from '../ui';

interface AccountChipsProps {
  label: string;
  hint?: string;
  accounts: Account[];
  value: string | undefined;
  onChange: (accountId: string | undefined) => void;
  /** Mostra o saldo ao lado do nome */
  showBalance?: boolean;
  isPrivacyMode?: boolean;
  /** Inclui a opção "Nenhuma" (desvincula) */
  allowNone?: boolean;
  /** Conta que não pode ser escolhida (ex.: a origem, ao escolher o destino) */
  excludeId?: string;
}

/** Escolha de conta em chips que quebram linha (sem rolagem lateral nem nome cortado). */
export const AccountChips: React.FC<AccountChipsProps> = ({
  label,
  hint,
  accounts,
  value,
  onChange,
  showBalance = false,
  isPrivacyMode = false,
  allowNone = false,
  excludeId,
}) => {
  const visible = accounts.filter((a) => a.id !== excludeId);
  return (
    <Field
      label={label}
      hint={visible.length === 0 ? 'Nenhuma conta disponível. Cadastre uma em Carteira.' : hint}
    >
      <View style={styles.row}>
        {allowNone ? (
          <Chip label="Nenhuma" selected={!value} onPress={() => onChange(undefined)} />
        ) : null}
        {visible.map((acc) => (
          <Chip
            key={acc.id}
            label={
              showBalance
                ? `${acc.name} · ${maskValue(formatCurrency(acc.balance), isPrivacyMode)}`
                : acc.name
            }
            color={acc.color}
            dot
            selected={value === acc.id}
            onPress={() => onChange(acc.id)}
          />
        ))}
      </View>
    </Field>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
});
