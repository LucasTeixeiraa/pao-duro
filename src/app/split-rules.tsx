import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SplitRuleSheet } from '../components/couple/SplitRuleSheet';
import { ScreenContainer } from '../components/ScreenContainer';
import { Button, Card, ConfirmActionModal, EmptyState, IconButton, ScreenHeader } from '../components/ui';
import { useFinancial } from '../context/FinancialContext';
import type { CoupleSplitRule } from '../domain/splitRules';
import { useSheet } from '../hooks/useSheet';
import { colors, withAlpha } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { formatPercentage } from '../utils/formatters';

/** A Dois › Regras de divisão: categorias/subcategorias que já abrem divididas no Lançar. */
export default function SplitRulesScreen() {
  const router = useRouter();
  const { splitRules, allCategories, deleteSplitRule, isSharedAccountActive } = useFinancial();
  const sheet = useSheet<CoupleSplitRule>();
  const [toDelete, setToDelete] = useState<CoupleSplitRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(() => {
    const byId = new Map(allCategories.map((c) => [c.id, c]));
    return splitRules
      .map((rule) => ({ rule, category: byId.get(rule.categoryId) }))
      .sort(
        (a, b) =>
          (a.category?.name ?? '').localeCompare(b.category?.name ?? '', 'pt-BR') ||
          a.rule.subcategory.localeCompare(b.rule.subcategory, 'pt-BR')
      );
  }, [splitRules, allCategories]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteSplitRule(toDelete.id);
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const describe = (rule: CoupleSplitRule) =>
    rule.mode === 'fixed' && rule.myPct !== null
      ? `Minha parte ${formatPercentage(rule.myPct, 2)}`
      : 'Proporcional às rendas';

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Regras de divisão"
        subtitle="A Dois"
        onBack={() => router.back()}
        right={
          isSharedAccountActive ? (
            <IconButton icon="add" accessibilityLabel="Nova regra" onPress={() => sheet.open()} />
          ) : null
        }
      />

      {!isSharedAccountActive ? (
        <EmptyState
          icon="people-outline"
          title="Casal não pareado"
          description="Faça o pareamento em A Dois para criar regras de divisão."
        />
      ) : (
        <View style={styles.content}>
          <Text style={styles.intro}>
            Despesas novas dessas categorias já abrem com &quot;Dividir&quot; ligado no Lançar. A regra
            da subcategoria vale antes da regra da categoria inteira. Favoritos, Repetir e edições não
            mudam. Cada aparelho tem as próprias regras; elas vão no backup, não na sincronização.
          </Text>

          {rows.length === 0 ? (
            <EmptyState
              icon="git-branch-outline"
              title="Nenhuma regra"
              description="Exemplo: Moradia sempre dividida pela proporção das rendas."
              actionLabel="Criar regra"
              onAction={() => sheet.open()}
            />
          ) : (
            <Card variant="default" style={styles.list}>
              {rows.map(({ rule, category }, index) => {
                const inactive = category?.isActive === false;
                const tint = category?.color ?? colors.textMuted;
                return (
                  <Pressable
                    key={rule.id}
                    onPress={() => sheet.open(rule)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar regra de ${category?.name ?? 'categoria'}`}
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 && styles.rowDivider,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={[styles.icon, { backgroundColor: withAlpha(tint, 0.14) }]}>
                      <MaterialIcons
                        name={(category?.icon ?? 'category') as React.ComponentProps<typeof MaterialIcons>['name']}
                        size={18}
                        color={tint}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.title} numberOfLines={1}>
                        {category?.name ?? 'Categoria removida'}
                        {rule.subcategory ? ` › ${rule.subcategory}` : ''}
                      </Text>
                      <Text style={styles.caption} numberOfLines={1}>
                        {describe(rule)}
                        {inactive ? ' · categoria inativa, não dispara' : ''}
                      </Text>
                    </View>
                    <IconButton
                      icon="trash-outline"
                      variant="ghost"
                      color={colors.expense}
                      accessibilityLabel="Excluir regra"
                      onPress={() => setToDelete(rule)}
                    />
                  </Pressable>
                );
              })}
            </Card>
          )}

          {rows.length > 0 ? (
            <Button label="Nova regra" icon="add" variant="secondary" fullWidth onPress={() => sheet.open()} />
          ) : null}
        </View>
      )}

      <SplitRuleSheet
        key={`split-rule-${sheet.sheetKey}`}
        visible={sheet.visible}
        rule={sheet.payload ?? undefined}
        onClose={sheet.close}
      />

      <ConfirmActionModal
        visible={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title="Excluir regra?"
        description="Lançamentos já feitos continuam como estão."
        accountingEffect="Despesas novas desta categoria deixam de abrir divididas."
        confirmLabel="Excluir"
        isLoading={deleting}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[7],
  },
  intro: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  list: {
    paddingVertical: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[5],
    paddingVertical: spacing[5],
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowPressed: {
    opacity: 0.7,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
