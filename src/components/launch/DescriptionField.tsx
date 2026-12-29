import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { hasPhysicalKeyboard } from '../../constants/platform';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

/** Descrição opcional do lançamento, com a sugestão de categoria aprendida do histórico. */
export const DescriptionField: React.FC<{
  form: LaunchForm;
  onFocus?: () => void;
  /** Enter no computador */
  onSubmit?: () => void;
}> = ({ form, onFocus, onSubmit }) => {
  const { suggestedRule, activeSubcategory, isTransfer } = form;

  return (
    <View>
      <View style={styles.row}>
        <Ionicons name="create-outline" size={layout.iconMd} color={colors.textMuted} />
        <TextInput
          style={styles.input}
          placeholder={
            isTransfer
              ? 'Observação (opcional)'
              : `Descrição (opcional)${activeSubcategory ? ` · ex.: ${activeSubcategory}` : ''}`
          }
          placeholderTextColor={colors.textMuted}
          value={form.title}
          onChangeText={form.setTitle}
          maxLength={50}
          returnKeyType="done"
          onFocus={onFocus}
          onSubmitEditing={hasPhysicalKeyboard ? onSubmit : undefined}
          accessibilityLabel="Descrição do lançamento"
        />
      </View>
      {suggestedRule && !isTransfer ? (
        <TouchableOpacity
          style={styles.suggestion}
          onPress={form.applySuggestion}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Usar a categoria sugerida: ${suggestedRule.categoryName}`}
        >
          <Ionicons name="flash" size={layout.iconSm} color={colors.warning} />
          <Text style={styles.suggestionText} numberOfLines={1}>
            Usar {suggestedRule.categoryName}
            {suggestedRule.subcategory ? ` · ${suggestedRule.subcategory}` : ''}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    ...typography.text.body,
    color: colors.textPrimary,
    paddingVertical: spacing[5],
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing[3],
    minHeight: layout.touchTarget - spacing[4],
    marginTop: spacing[4],
    paddingHorizontal: spacing[6],
    borderRadius: radius.full,
    backgroundColor: colors.warningSoft,
  },
  suggestionText: {
    ...typography.text.caption,
    color: colors.textPrimary,
    fontWeight: typography.weight.bold,
    flexShrink: 1,
  },
});
