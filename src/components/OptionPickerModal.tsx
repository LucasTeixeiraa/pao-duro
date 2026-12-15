import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { ModalSheet } from './ui/ModalSheet';

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
  icon?: string;
  iconFamily?: 'material' | 'ionicons';
  color?: string;
  badgeText?: string;
}

interface OptionPickerContentProps {
  options: PickerOption[];
  selectedValue?: string | null;
  onSelect: (option: PickerOption) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Esconde o círculo de seleção à direita (uso como menu de ações, sem item selecionado). */
  hideSelectionIndicator?: boolean;
}

export const OptionPickerContent: React.FC<OptionPickerContentProps> = ({
  options,
  selectedValue,
  onSelect,
  searchable,
  searchPlaceholder = 'Buscar...',
  emptyMessage = 'Nenhuma opção encontrada.',
  hideSelectionIndicator = false,
}) => {
  const [query, setQuery] = useState('');
  const showSearch = searchable ?? options.length > 6;

  const filteredOptions = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(clean) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(clean))
    );
  }, [options, query]);

  return (
    <View style={styles.contentWrapper}>
      {showSearch && (
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <FlatList
        data={filteredOptions}
        keyExtractor={(item) => item.value}
        style={[styles.list, { flexShrink: 1 }]}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={true}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={() => (
          <View style={styles.emptyBox}>
            <Ionicons name="folder-open-outline" size={32} color={colors.textMuted} />
            <Text style={styles.emptyText}>{emptyMessage}</Text>
          </View>
        )}
        renderItem={({ item }) => {
          const isSelected = selectedValue === item.value;
          const accent = item.color || colors.primaryLight;

          return (
            <TouchableOpacity
              style={[
                styles.row,
                isSelected && {
                  backgroundColor: `${accent}18`,
                  borderColor: accent,
                },
              ]}
              onPress={() => onSelect(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              // Rótulo explícito: sem ele o leitor de tela lê o glifo do ícone (ex.: \ue56c)
              accessibilityLabel={item.subtitle ? `${item.label}, ${item.subtitle}` : item.label}
            >
              <View style={styles.rowLeft}>
                {item.icon ? (
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: withAlpha(accent, 0.13) },
                    ]}
                  >
                    {item.iconFamily === 'material' ? (
                      <MaterialIcons
                        name={
                          (item.icon as keyof typeof MaterialIcons.glyphMap) ||
                          'folder'
                        }
                        size={19}
                        color={accent}
                      />
                    ) : (
                      <Ionicons
                        name={
                          (item.icon as keyof typeof Ionicons.glyphMap) ||
                          'ellipse-outline'
                        }
                        size={18}
                        color={accent}
                      />
                    )}
                  </View>
                ) : (
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: accent },
                    ]}
                  />
                )}

                <View style={styles.labelContainer}>
                  <Text
                    style={[
                      styles.rowLabel,
                      isSelected && { color: colors.textPrimary, fontWeight: '700' },
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                  {item.subtitle ? (
                    <Text style={styles.rowSubtitle} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.rowRight}>
                {item.badgeText ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.badgeText}</Text>
                  </View>
                ) : null}

                {hideSelectionIndicator ? null : (
                  <View
                    style={[
                      styles.radioOuter,
                      isSelected && { borderColor: accent, backgroundColor: accent },
                    ]}
                  >
                    {isSelected && (
                      <Ionicons name="checkmark" size={13} color={colors.onAccent} />
                    )}
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
};

interface OptionPickerModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: PickerOption[];
  selectedValue?: string | null;
  onSelect: (option: PickerOption) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Renderiza como overlay interno dentro de outro Modal (evita bug de modais aninhados no iOS) */
  inlineOverlay?: boolean;
  /** Esconde o círculo de seleção à direita (uso como menu de ações, sem item selecionado). */
  hideSelectionIndicator?: boolean;
}

export const OptionPickerModal: React.FC<OptionPickerModalProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  options,
  selectedValue,
  onSelect,
  searchable,
  searchPlaceholder,
  emptyMessage,
  inlineOverlay = false,
  hideSelectionIndicator,
}) => {
  const handleSelect = (opt: PickerOption) => {
    onSelect(opt);
    onClose();
  };

  if (inlineOverlay) {
    if (!visible) return null;
    return (
      <View style={styles.inlineOverlayRoot}>
        <Pressable style={styles.inlineBackdrop} onPress={onClose} />
        <View style={styles.inlineSheet}>
          <View style={styles.inlineHandle} />
          <View style={styles.inlineHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inlineTitle} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.inlineSubtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.inlineCloseBtn}
              onPress={onClose}
              hitSlop={9}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            >
              <Ionicons name="close" size={19} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <OptionPickerContent
            options={options}
            selectedValue={selectedValue}
            onSelect={handleSelect}
            searchable={searchable}
            searchPlaceholder={searchPlaceholder}
            emptyMessage={emptyMessage}
            hideSelectionIndicator={hideSelectionIndicator}
          />
        </View>
      </View>
    );
  }

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      scrollable={false}
      contentStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 }}
    >
      <OptionPickerContent
        options={options}
        selectedValue={selectedValue}
        onSelect={handleSelect}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        emptyMessage={emptyMessage}
        hideSelectionIndicator={hideSelectionIndicator}
      />
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  contentWrapper: {
    maxHeight: 420,
    // Com o teclado aberto a folha encolhe: a lista encolhe junto e o resultado fica visível
    flexShrink: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    paddingVertical: 2,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingBottom: 8,
  },
  separator: {
    height: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    marginRight: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginHorizontal: 6,
  },
  labelContainer: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  rowSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  inlineOverlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  inlineBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
  },
  inlineSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingBottom: 22,
    maxHeight: '82%',
  },
  inlineHandle: {
    width: 38,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderLight,
    alignSelf: 'center',
    marginTop: spacing[4],
    marginBottom: spacing[2],
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 10,
  },
  inlineTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  inlineSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  inlineCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
