import React, { useLayoutEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '../../theme/colors';

const ROW_HEIGHT = 46;
const ROW_GAP = 6;
const STRIDE = ROW_HEIGHT + ROW_GAP;
const LONG_PRESS_MS = 250;

export interface SubcategoryListItem {
  key: string;
  label: string;
}

interface DraggableSubcategoryListProps {
  items: SubcategoryListItem[];
  accentColor: string;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  /** Toque no nome (ex.: renomear). */
  onPressItem?: (index: number) => void;
  /** Quando devolve um nó, ele substitui o nome da linha (ex.: campo de renomear). */
  renderEditor?: (index: number) => React.ReactNode;
  /** Avisa o pai para travar a rolagem enquanto arrasta. */
  onDragActiveChange?: (active: boolean) => void;
}

/**
 * Lista de subcategorias reordenável: segure uma linha e arraste.
 * A primeira da lista é a padrão no lançamento.
 */
export const DraggableSubcategoryList: React.FC<DraggableSubcategoryListProps> = ({
  items,
  accentColor,
  onMove,
  onRemove,
  onPressItem,
  renderEditor,
  onDragActiveChange,
}) => {
  const draggingIndex = useSharedValue(-1);
  const hoverIndex = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const pendingReset = useRef(false);

  // Só zera o arraste depois que a nova ordem foi desenhada (evita a linha "voltar")
  useLayoutEffect(() => {
    if (!pendingReset.current) return;
    pendingReset.current = false;
    draggingIndex.set(-1);
    hoverIndex.set(-1);
    dragY.set(0);
  }, [items, draggingIndex, hoverIndex, dragY]);

  const handleDragStart = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onDragActiveChange?.(true);
  };

  const handleDrop = (from: number, to: number) => {
    onDragActiveChange?.(false);
    if (from === to) {
      draggingIndex.set(-1);
      hoverIndex.set(-1);
      dragY.set(0);
      return;
    }
    pendingReset.current = true;
    onMove(from, to);
  };

  return (
    <View style={{ height: Math.max(0, items.length * STRIDE - ROW_GAP) }}>
      {items.map((item, index) => (
        <DraggableRow
          key={item.key}
          item={item}
          index={index}
          count={items.length}
          accentColor={accentColor}
          draggingIndex={draggingIndex}
          hoverIndex={hoverIndex}
          dragY={dragY}
          onDragStart={handleDragStart}
          onDrop={handleDrop}
          onMove={onMove}
          onRemove={onRemove}
          onPressItem={onPressItem}
          editor={renderEditor?.(index)}
        />
      ))}
    </View>
  );
};

interface DraggableRowProps {
  item: SubcategoryListItem;
  index: number;
  count: number;
  accentColor: string;
  draggingIndex: SharedValue<number>;
  hoverIndex: SharedValue<number>;
  dragY: SharedValue<number>;
  onDragStart: () => void;
  onDrop: (from: number, to: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onPressItem?: (index: number) => void;
  editor?: React.ReactNode;
}

const DraggableRow: React.FC<DraggableRowProps> = ({
  item,
  index,
  count,
  accentColor,
  draggingIndex,
  hoverIndex,
  dragY,
  onDragStart,
  onDrop,
  onMove,
  onRemove,
  onPressItem,
  editor,
}) => {
  const isDefault = index === 0;

  const pan = Gesture.Pan()
    .enabled(!editor)
    .activateAfterLongPress(LONG_PRESS_MS)
    .onStart(() => {
      draggingIndex.set(index);
      hoverIndex.set(index);
      dragY.set(0);
      scheduleOnRN(onDragStart);
    })
    .onUpdate((e) => {
      const maxY = (count - 1 - index) * STRIDE;
      const minY = -index * STRIDE;
      const y = Math.min(maxY, Math.max(minY, e.translationY));
      dragY.set(y);
      hoverIndex.set(Math.min(count - 1, Math.max(0, Math.round((index * STRIDE + y) / STRIDE))));
    })
    .onEnd(() => {
      const to = hoverIndex.get();
      dragY.set(
        withTiming((to - index) * STRIDE, { duration: 120 }, () => {
          scheduleOnRN(onDrop, index, to);
        })
      );
    });

  const animatedStyle = useAnimatedStyle(() => {
    const from = draggingIndex.value;
    if (from === index) {
      return {
        transform: [{ translateY: dragY.value }, { scale: 1.02 }],
        zIndex: 10,
        elevation: 8,
        opacity: 0.95,
      };
    }
    if (from < 0) {
      return { transform: [{ translateY: 0 }, { scale: 1 }], zIndex: 0, elevation: 0, opacity: 1 };
    }
    const to = hoverIndex.value;
    let shift = 0;
    if (from < to && index > from && index <= to) shift = -STRIDE;
    else if (from > to && index >= to && index < from) shift = STRIDE;
    return {
      transform: [{ translateY: withTiming(shift, { duration: 150 }) }, { scale: 1 }],
      zIndex: 0,
      elevation: 0,
      opacity: 1,
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.row,
          { top: index * STRIDE },
          isDefault && { borderColor: accentColor, backgroundColor: `${accentColor}15` },
          animatedStyle,
        ]}
        accessible={!editor}
        accessibilityLabel={`${item.label}${isDefault ? ', padrão' : ''}`}
        accessibilityHint="Segure e arraste para reordenar"
        accessibilityActions={[
          { name: 'moveUp', label: 'Mover para cima' },
          { name: 'moveDown', label: 'Mover para baixo' },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'moveUp' && index > 0) onMove(index, index - 1);
          if (e.nativeEvent.actionName === 'moveDown' && index < count - 1) onMove(index, index + 1);
        }}
      >
        <Ionicons name="reorder-three" size={20} color={colors.textMuted} />

        <View style={styles.labelArea}>
          {editor ?? (
            <TouchableOpacity
              style={styles.labelTouch}
              onPress={onPressItem ? () => onPressItem(index) : undefined}
              disabled={!onPressItem}
              accessibilityLabel={onPressItem ? `Renomear ${item.label}` : undefined}
            >
              <Text
                style={[styles.label, isDefault && styles.labelDefault]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              {onPressItem ? (
                <Ionicons name="pencil" size={11} color={colors.textMuted} />
              ) : null}
            </TouchableOpacity>
          )}
        </View>

        {isDefault && !editor ? (
          <View style={[styles.defaultBadge, { backgroundColor: `${accentColor}30` }]}>
            <Text style={[styles.defaultBadgeText, { color: accentColor }]}>Padrão</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.removeBtn}
          onPress={() => onRemove(index)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={`Remover ${item.label}`}
        >
          <Ionicons name="trash-outline" size={15} color={colors.textMuted} />
        </TouchableOpacity>
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  labelArea: {
    flex: 1,
    justifyContent: 'center',
  },
  labelTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  label: {
    flexShrink: 1,
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  labelDefault: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  defaultBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  removeBtn: {
    padding: 4,
  },
});
