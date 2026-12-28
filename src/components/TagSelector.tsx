import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { Tag } from '../types';
import { Button, Chip, Field } from './ui';

interface TagSelectorProps {
  availableTags: Tag[];
  selectedTags: string[];
  onToggleTag: (tagName: string) => void;
  onCreateTag?: (tagName: string) => void;
}

/** Tags do lançamento: tocar marca; "Nova tag" abre o campo ali mesmo, sem outra janela. */
export const TagSelector: React.FC<TagSelectorProps> = ({ availableTags, selectedTags, onToggleTag, onCreateTag }) => {
  const [newTag, setNewTag] = useState<string | null>(null);
  const clean = (newTag ?? '').replace(/^#/, '').trim();

  const create = () => {
    if (!clean) return;
    const existing = availableTags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
    if (!existing) onCreateTag?.(clean);
    const name = existing?.name ?? clean;
    if (!selectedTags.includes(name)) onToggleTag(name);
    setNewTag(null);
  };

  return (
    <Field label="Tags (opcional)">
      <View style={styles.chips}>
        {availableTags.map((tag) => (
          <Chip
            key={tag.id}
            label={`#${tag.name}`}
            color={tag.color}
            selected={selectedTags.includes(tag.name)}
            onPress={() => onToggleTag(tag.name)}
          />
        ))}
        {newTag === null ? <Chip label="Nova tag" icon="add" onPress={() => setNewTag('')} /> : null}
      </View>
      {newTag !== null ? (
        <View style={styles.newRow}>
          <TextInput
            style={styles.input}
            placeholder="Ex.: Reforma"
            placeholderTextColor={colors.textMuted}
            value={newTag}
            onChangeText={setNewTag}
            onSubmitEditing={create}
            returnKeyType="done"
            maxLength={24}
            autoFocus
            accessibilityLabel="Nome da nova tag"
          />
          <Button
            label={clean ? 'Criar' : 'Cancelar'}
            variant={clean ? 'primary' : 'ghost'}
            onPress={clean ? create : () => setNewTag(null)}
          />
        </View>
      ) : null}
    </Field>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], marginTop: spacing[4] },
  input: {
    flex: 1,
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing[6],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    color: colors.textPrimary,
    ...typography.text.body,
  },
});
