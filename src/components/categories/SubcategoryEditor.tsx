import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../../theme/colors';
import { DraggableSubcategoryList, SubcategoryListItem } from './DraggableSubcategoryList';

interface SubcategoryEditorProps {
  items: SubcategoryListItem[];
  accentColor: string;
  /** Devolve true se adicionou (o campo é limpo). */
  onAdd: (name: string) => boolean;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onPressItem?: (index: number) => void;
  renderEditor?: (index: number) => React.ReactNode;
  onDragActiveChange?: (active: boolean) => void;
  /** Foco no campo de nova subcategoria (para rolar até ele com o teclado aberto). */
  onInputFocus?: () => void;
}

/** Campo para adicionar subcategorias + lista reordenável (segurar e arrastar). */
export const SubcategoryEditor: React.FC<SubcategoryEditorProps> = ({
  items,
  accentColor,
  onAdd,
  onInputFocus,
  ...listProps
}) => {
  const [text, setText] = useState('');

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (onAdd(trimmed)) setText('');
  };

  return (
    <View>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Nova subcategoria..."
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          onFocus={onInputFocus}
          returnKeyType="done"
          submitBehavior="submit"
          maxLength={40}
        />
        <TouchableOpacity style={styles.addButton} onPress={submit} activeOpacity={0.8}>
          <Ionicons name="add" size={18} color={colors.onPrimary} />
          <Text style={styles.addButtonText}>Adicionar</Text>
        </TouchableOpacity>
      </View>

      {items.length > 0 ? (
        <>
          <DraggableSubcategoryList items={items} accentColor={accentColor} {...listProps} />
          <Text style={styles.hint}>
            A primeira da lista é a padrão ao lançar. Segure e arraste para reordenar.
          </Text>
        </>
      ) : (
        <Text style={styles.hint}>
          Nenhuma subcategoria ainda. Digite acima e toque em Adicionar.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: colors.textPrimary,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    borderRadius: 12,
    justifyContent: 'center',
  },
  addButtonText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  hint: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 10,
    fontStyle: 'italic',
  },
});
