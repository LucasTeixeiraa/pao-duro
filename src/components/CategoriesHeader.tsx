import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

interface CategoriesHeaderProps {
  onBack: () => void;
  onMerge: () => void;
  onAdd: () => void;
}

/** Cabeçalho da tela de Categorias: voltar, título, mesclar e nova. */
export const CategoriesHeader: React.FC<CategoriesHeaderProps> = ({ onBack, onMerge, onAdd }) => (
  <View style={styles.header}>
    <View style={styles.headerLeft}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={onBack}
        hitSlop={4}
        activeOpacity={0.7}
        accessibilityLabel="Voltar"
      >
        <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
      </TouchableOpacity>
      <View>
        <Text style={styles.title}>Categorias</Text>
        <Text style={styles.subtitle}>Gerencie receitas, despesas e tetos</Text>
      </View>
    </View>

    <TouchableOpacity
      style={styles.mergeButton}
      onPress={onMerge}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Mesclar categorias parecidas"
    >
      <Ionicons name="git-merge-outline" size={18} color={colors.textPrimary} />
    </TouchableOpacity>
    <TouchableOpacity
      style={styles.addButton}
      onPress={onAdd}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      activeOpacity={0.8}
    >
      <Ionicons name="add" size={18} color={colors.onAccent} />
      <Text style={styles.addButtonText}>Nova</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 4,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mergeButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 1,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  addButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '700',
  },
});
