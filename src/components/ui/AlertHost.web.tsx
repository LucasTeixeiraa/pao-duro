import React, { useSyncExternalStore } from 'react';
import { Alert, AlertButton, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from './Button';

interface PendingAlert {
  id: number;
  title: string;
  message: string;
  buttons: AlertButton[];
}

let queue: PendingAlert[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const update = (next: PendingAlert[]) => {
  queue = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// O `Alert` do react-native-web não faz nada. Trocar o método aqui vale para todas as telas.
Alert.alert = (title, message, buttons) => {
  update([
    ...queue,
    { id: nextId++, title: title ?? '', message: message ?? '', buttons: buttons?.length ? [...buttons] : [{ text: 'OK' }] },
  ]);
};

/** Avisos do app na versão web, um por vez, no lugar do `Alert` do celular. */
export const AlertHost: React.FC = () => {
  const current = useSyncExternalStore(
    subscribe,
    () => queue[0],
    () => undefined
  );
  if (!current) return null;

  const press = (button?: AlertButton) => {
    update(queue.filter((a) => a.id !== current.id));
    void button?.onPress?.();
  };
  // Esc e o toque fora valem como a saída segura; sem ela, a pessoa tem de escolher
  const cancel = current.buttons.find((b) => b.style === 'cancel');
  const dismiss = () => {
    if (cancel) press(cancel);
    else if (current.buttons.length === 1) press(current.buttons[0]);
  };
  const stacked = current.buttons.length > 2;

  return (
    <Modal key={current.id} visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.center}>
        <Pressable style={styles.backdrop} onPress={dismiss} accessibilityLabel="Fechar aviso" />
        <View style={styles.dialog} role="alertdialog" aria-label={current.title}>
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          <View style={[styles.actions, stacked && styles.stacked]}>
            {current.buttons.map((button, i) => (
              <View key={`${i}-${button.text}`} style={stacked ? undefined : styles.action}>
                <Button
                  label={button.text ?? 'OK'}
                  variant={button.style === 'destructive' ? 'danger' : button.style === 'cancel' ? 'secondary' : 'primary'}
                  fullWidth
                  onPress={() => press(button)}
                />
              </View>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: layout.screenPadding },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  dialog: {
    width: '100%',
    maxWidth: 420,
    padding: spacing[10],
    gap: spacing[6],
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { ...typography.text.sectionTitle, color: colors.textPrimary },
  message: { ...typography.text.body, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: spacing[5], marginTop: spacing[4] },
  stacked: { flexDirection: 'column' },
  action: { flex: 1 },
});
