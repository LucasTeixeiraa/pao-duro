import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { formatCurrency, maskValue } from '../utils/formatters';
import { useFinancial } from '../context/FinancialContext';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { Category } from '../types';
import { normalizeText } from '../utils/text';
import { errorMessage } from './wallet/sheetStyles';
import { Button, Chip, ConfirmActionModal, ModalSheet } from './ui';

interface CategoryMergeSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Receitas só se juntam com receitas; despesas fixas e variáveis entre si. */
const sameGroup = (a: Category, b: Category) =>
  (a.classification === 'receita') === (b.classification === 'receita');

/** Pares parecidos do mesmo grupo: um nome contém o outro ("Saúde" × "Saúde & Bem-Estar"). */
function findSimilarPairs(categories: Category[]): [Category, Category][] {
  const pairs: [Category, Category][] = [];
  for (let i = 0; i < categories.length; i++) {
    for (let j = i + 1; j < categories.length; j++) {
      const a = categories[i];
      const b = categories[j];
      if (!sameGroup(a, b)) continue;
      const na = normalizeText(a.name);
      const nb = normalizeText(b.name);
      if (na.length < 3 || nb.length < 3) continue;
      // A mais curta é a origem sugerida; a mais completa fica
      if (nb.includes(na)) pairs.push([a, b]);
      else if (na.includes(nb)) pairs.push([b, a]);
    }
  }
  return pairs.slice(0, 4);
}

/**
 * Mescla duas categorias (receita com receita; despesas entre si): lançamentos, fixas, regras e subcategorias
 * da origem passam para o destino; a origem fica inativa.
 */
export const CategoryMergeSheet: React.FC<CategoryMergeSheetProps> = ({ visible, onClose }) => {
  const { categories, mergeCategories, countCategoryTransactions, isPrivacyMode } =
    useFinancial();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ count: number } | null>(null);
  const [merging, setMerging] = useState(false);

  const source = categories.find((c) => c.id === sourceId) ?? null;
  const target = categories.find((c) => c.id === targetId) ?? null;
  const suggestions = useMemo(() => findSimilarPairs(categories), [categories]);
  const targets = source
    ? categories.filter((c) => sameGroup(c, source) && c.id !== source.id)
    : [];

  const pickSource = (id: string) => {
    setSourceId(id);
    setTargetId(null);
  };

  const askConfirm = async () => {
    if (!source) return;
    setConfirm({ count: await countCategoryTransactions(source.id) });
  };

  const runMerge = async () => {
    if (!source || !target) return;
    setMerging(true);
    try {
      await mergeCategories(source.id, target.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setConfirm(null);
      setSourceId(null);
      setTargetId(null);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível mesclar', errorMessage(err));
    } finally {
      setMerging(false);
    }
  };

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title="Mesclar categorias"
        subtitle="Junta duas categorias parecidas em uma só"
        scrollable
      >
        <View style={styles.form}>
          {suggestions.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Parecidas</Text>
              <View style={styles.wrap}>
                {suggestions.map(([from, to]) => (
                  <Chip
                    key={`${from.id}-${to.id}`}
                    label={`${from.name} → ${to.name}`}
                    icon="git-merge-outline"
                    color={colors.warning}
                    selected={sourceId === from.id && targetId === to.id}
                    onPress={() => {
                      setSourceId(from.id);
                      setTargetId(to.id);
                    }}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>1. Juntar esta (fica inativa)</Text>
            <View style={styles.wrap}>
              {categories.map((c) => (
                <Chip key={c.id} label={c.name} color={c.color} dot selected={sourceId === c.id} onPress={() => pickSource(c.id)} />
              ))}
            </View>
          </View>

          {source ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>2. Dentro desta (fica)</Text>
              {targets.length === 0 ? (
                <Text style={styles.hint}>Não há outra categoria compatível (receita só com receita).</Text>
              ) : (
                <View style={styles.wrap}>
                  {targets.map((c) => (
                    <Chip key={c.id} label={c.name} color={c.color} dot selected={targetId === c.id} onPress={() => setTargetId(c.id)} />
                  ))}
                </View>
              )}
            </View>
          ) : null}

          <Button
            label={source && target ? `Mesclar ${source.name} em ${target.name}` : 'Escolha as duas categorias'}
            icon="git-merge-outline"
            size="lg"
            fullWidth
            disabled={!source || !target}
            onPress={() => void askConfirm()}
          />
        </View>
      </ModalSheet>

      <ConfirmActionModal
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => void runMerge()}
        title={`Mesclar "${source?.name ?? ''}"?`}
        description={`${confirm?.count ?? 0} lançamento(s), as despesas fixas, as regras e as subcategorias passam para "${target?.name ?? ''}". "${source?.name ?? ''}" fica inativa.${
          // Mesma regra do repositório: destino sem teto herda o teto da origem
          source?.budgetLimit != null && target?.budgetLimit == null
            ? ` O teto de ${maskValue(formatCurrency(source.budgetLimit), isPrivacyMode)} de "${source.name}" passa a valer para "${target?.name ?? ''}".`
            : ''
        } Não dá para desfazer automaticamente.`}
        confirmLabel="Mesclar"
        variant="warning"
        icon="git-merge-outline"
        isLoading={merging}
      />
    </>
  );
};

const styles = StyleSheet.create({
  form: {
    gap: spacing[10],
    paddingBottom: spacing[6],
  },
  section: {
    gap: spacing[5],
  },
  sectionTitle: {
    ...typography.text.caption,
    color: colors.textMuted,
    fontWeight: typography.weight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  hint: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
