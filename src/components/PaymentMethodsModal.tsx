import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFinancial } from '../context/FinancialContext';
import { ConfirmActionModal } from './ui';
import { colors } from '../theme/colors';

interface PaymentMethodsModalProps {
  visible: boolean;
  onClose: () => void;
}

const PM_ICONS = [
  'flash-outline',
  'card-outline',
  'wallet-outline',
  'cash-outline',
  'business-outline',
  'receipt-outline',
  'phone-portrait-outline',
  'gift-outline',
];

const PM_COLORS = [
  colors.primary,
  colors.couple,
  colors.secondary,
  colors.brand,
  colors.categories.shopping,
  colors.categories.housing,
  colors.danger,
  colors.accentBlue,
];

export const PaymentMethodsModal: React.FC<PaymentMethodsModalProps> = ({
  visible,
  onClose,
}) => {
  const {
    paymentMethods,
    addPaymentMethod,
    deletePaymentMethod,
    reorderPaymentMethods,
    setFavoritePaymentMethod,
  } = useFinancial();

  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('card-outline');
  const [newColor, setNewColor] = useState<string>(colors.primary);
  const [toDelete, setToDelete] = useState<{ id: string; name: string } | null>(null);

  const handleAdd = async () => {
    if (!newName.trim()) {
      Alert.alert('Aviso', 'Informe um nome para a forma de pagamento.');
      return;
    }
    try {
      await addPaymentMethod({
        name: newName.trim(),
        icon: newIcon,
        color: newColor,
        isFavorite: paymentMethods.length === 0,
      });
      setNewName('');
      setIsAdding(false);
    } catch (err) {
      Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  const handleDelete = (id: string, name: string) => {
    if (paymentMethods.length <= 1) {
      Alert.alert(
        'Aviso',
        'Você deve manter pelo menos uma forma de pagamento cadastrada.'
      );
      return;
    }
    setToDelete({ id, name });
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deletePaymentMethod(toDelete.id);
      setToDelete(null);
    } catch (err) {
      Alert.alert('Não foi possível remover', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Formas de Pagamento</Text>
              <Text style={styles.subtitle}>
                Ordene e marque a favorita para preenchimento rápido
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.contentScroll}
            showsVerticalScrollIndicator={false}
          >
            {/* Lista de Formas de Pagamento */}
            <View style={styles.listContainer}>
              {paymentMethods.map((pm, index) => {
                return (
                  <View key={pm.id} style={styles.pmRow}>
                    <View style={styles.pmLeft}>
                      <TouchableOpacity
                        style={styles.favStar}
                        onPress={() => setFavoritePaymentMethod(pm.id)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name={pm.isFavorite ? 'star' : 'star-outline'}
                          size={18}
                          color={
                            pm.isFavorite
                              ? colors.accentYellow
                              : colors.textMuted
                          }
                        />
                      </TouchableOpacity>

                      <View
                        style={[
                          styles.iconCircle,
                          { backgroundColor: `${pm.color}25` },
                        ]}
                      >
                        <Ionicons
                          name={pm.icon as keyof typeof Ionicons.glyphMap}
                          size={18}
                          color={pm.color}
                        />
                      </View>

                      <View style={styles.pmDetails}>
                        <Text style={styles.pmName}>{pm.name}</Text>
                        {pm.isFavorite && (
                          <Text style={styles.pmFavTag}>Padrão favorito</Text>
                        )}
                      </View>
                    </View>

                    {/* Controles de Ordenação e Exclusão */}
                    <View style={styles.pmActions}>
                      <TouchableOpacity
                        style={[
                          styles.arrowBtn,
                          index === 0 && styles.arrowDisabled,
                        ]}
                        disabled={index === 0}
                        onPress={() => reorderPaymentMethods(index, index - 1)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="arrow-up"
                          size={14}
                          color={
                            index === 0
                              ? colors.surfaceSubtle
                              : colors.textPrimary
                          }
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.arrowBtn,
                          index === paymentMethods.length - 1 &&
                            styles.arrowDisabled,
                        ]}
                        disabled={index === paymentMethods.length - 1}
                        onPress={() => reorderPaymentMethods(index, index + 1)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="arrow-down"
                          size={14}
                          color={
                            index === paymentMethods.length - 1
                              ? colors.surfaceSubtle
                              : colors.textPrimary
                          }
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => handleDelete(pm.id, pm.name)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color={colors.textMuted}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Formulário de Adicionar Nova */}
            {isAdding ? (
              <View style={styles.addCard}>
                <Text style={styles.addTitle}>Nova Forma de Pagamento</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Nome (ex: Cartão XP, Vale Alimentação)"
                  placeholderTextColor={colors.textMuted}
                  value={newName}
                  onChangeText={setNewName}
                  maxLength={30}
                />

                <Text style={styles.subLabel}>Ícone</Text>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.iconPickerRow}
                >
                  {PM_ICONS.map((ic) => (
                    <TouchableOpacity
                      key={ic}
                      style={[
                        styles.iconChoice,
                        newIcon === ic && {
                          borderColor: newColor,
                          backgroundColor: `${newColor}25`,
                        },
                      ]}
                      onPress={() => setNewIcon(ic)}
                      hitSlop={SWATCH_HIT_SLOP}
                      accessibilityRole="button"
                      accessibilityState={{ selected: newIcon === ic }}
                    >
                      <Ionicons
                        name={ic as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={newIcon === ic ? newColor : colors.textMuted}
                      />
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.subLabel}>Cor</Text>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.colorPickerRow}
                >
                  {PM_COLORS.map((c, i) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.colorChoice,
                        { backgroundColor: c },
                        newColor === c && styles.colorChoiceActive,
                      ]}
                      onPress={() => setNewColor(c)}
                      hitSlop={SWATCH_HIT_SLOP}
                      accessibilityRole="button"
                      accessibilityLabel={`Cor ${i + 1}`}
                      accessibilityState={{ selected: newColor === c }}
                    >
                      {newColor === c && (
                        <Ionicons name="checkmark" size={14} color={colors.onAccent} />
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={styles.addActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelAddBtn}
                    onPress={() => setIsAdding(false)}
                  >
                    <Text style={styles.cancelAddBtnText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.confirmAddBtn}
                    onPress={handleAdd}
                  >
                    <Text style={styles.confirmAddBtnText}>Salvar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.newButton}
                onPress={() => setIsAdding(true)}
              >
                <Ionicons name="add" size={18} color={colors.onAccent} />
                <Text style={styles.newButtonText}>Adicionar Nova Forma</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>
      <ConfirmActionModal
        visible={Boolean(toDelete)}
        title="Remover forma de pagamento"
        description={toDelete ? `Remover "${toDelete.name}"?` : ''}
        accountingEffect="Os lançamentos antigos continuam com o nome dela; nenhum saldo muda."
        confirmLabel="Remover"
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </Modal>
  );
};

// 40dp + 4dp de cada lado = 48dp, sem sobrepor o vizinho (gap de 8)
const SWATCH_HIT_SLOP = 4;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentScroll: {
    padding: 20,
  },
  listContainer: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: 16,
  },
  pmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pmLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  favStar: {
    padding: 4,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pmDetails: {
    flex: 1,
  },
  pmName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  pmFavTag: {
    fontSize: 10,
    color: colors.accentYellow,
    fontWeight: '600',
    marginTop: 1,
  },
  pmActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  arrowBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  arrowDisabled: {
    opacity: 0.3,
  },
  deleteBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
    gap: 6,
  },
  newButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  addCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 10,
  },
  addTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 10,
  },
  textInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.textPrimary,
    marginBottom: 12,
  },
  subLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  iconPickerRow: {
    flexDirection: 'row',
    gap: 8,
    // Folga para o hitSlop: fora dos limites do pai o toque não chega no Android
    paddingTop: SWATCH_HIT_SLOP,
    paddingHorizontal: SWATCH_HIT_SLOP,
    paddingBottom: 10,
  },
  iconChoice: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorPickerRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: SWATCH_HIT_SLOP,
    paddingHorizontal: SWATCH_HIT_SLOP,
    paddingBottom: 12,
  },
  colorChoice: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorChoiceActive: {
    borderWidth: 2,
    borderColor: colors.onAccent,
  },
  addActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  cancelAddBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelAddBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  confirmAddBtn: {
    flex: 1,
    backgroundColor: colors.income,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmAddBtnText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '700',
  },
});
