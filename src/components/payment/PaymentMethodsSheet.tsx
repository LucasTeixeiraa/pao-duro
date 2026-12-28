import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { PaymentMethod } from '../../types';
import { Badge, Button, Card, ConfirmActionModal, IconButton, ModalSheet } from '../ui';
import { SettingsRow } from '../settings/SettingsRow';
import { PaymentMethodForm } from './PaymentMethodForm';
import { describePaymentAccount } from './paymentLabels';

interface PaymentMethodsSheetProps {
  visible: boolean;
  onClose: () => void;
}

type Step = { kind: 'list' } | { kind: 'form'; method: PaymentMethod | null };

/** Ajustes › Formas de pagamento: lista, ordem e, ao tocar, edição com a conta padrão. */
export const PaymentMethodsSheet: React.FC<PaymentMethodsSheetProps> = ({ visible, onClose }) => {
  const { paymentMethods, accounts, reorderPaymentMethods, deletePaymentMethod } = useFinancial();
  const [step, setStep] = useState<Step>({ kind: 'list' });
  const [ordering, setOrdering] = useState(false);
  const [toDelete, setToDelete] = useState<PaymentMethod | null>(null);

  const backToList = () => setStep({ kind: 'list' });
  const close = () => {
    backToList();
    setOrdering(false);
    onClose();
  };
  const confirmDelete = async () => {
    if (!toDelete) return;
    await deletePaymentMethod(toDelete.id);
    setToDelete(null);
    backToList();
  };

  const isForm = step.kind === 'form';
  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={close}
        onBack={isForm ? backToList : undefined}
        title={isForm ? (step.method ? step.method.name : 'Nova forma de pagamento') : 'Formas de pagamento'}
        subtitle={isForm ? undefined : 'Toque numa delas para escolher de qual conta ela sai'}
      >
        {isForm ? (
          <PaymentMethodForm
            method={step.method}
            onDone={backToList}
            onRequestDelete={paymentMethods.length > 1 ? setToDelete : undefined}
          />
        ) : (
          <View style={styles.list}>
            <Card variant="default" padding="none">
              {paymentMethods.map((method, index) => (
                <SettingsRow
                  key={method.id}
                  label={method.name}
                  description={describePaymentAccount(method, accounts)}
                  icon={method.icon as React.ComponentProps<typeof SettingsRow>['icon']}
                  color={method.color}
                  onPress={ordering ? undefined : () => setStep({ kind: 'form', method })}
                  divider={index < paymentMethods.length - 1}
                  trailing={
                    ordering ? (
                      <View style={styles.arrows}>
                        <IconButton
                          icon="arrow-up"
                          disabled={index === 0}
                          onPress={() => void reorderPaymentMethods(index, index - 1)}
                          accessibilityLabel={`Subir ${method.name}`}
                        />
                        <IconButton
                          icon="arrow-down"
                          disabled={index === paymentMethods.length - 1}
                          onPress={() => void reorderPaymentMethods(index, index + 1)}
                          accessibilityLabel={`Descer ${method.name}`}
                        />
                      </View>
                    ) : method.isFavorite ? (
                      <Badge label="Preferida" color={colors.warning} />
                    ) : undefined
                  }
                />
              ))}
            </Card>
            <Button
              label="Nova forma de pagamento"
              icon="add"
              fullWidth
              onPress={() => setStep({ kind: 'form', method: null })}
            />
            {paymentMethods.length > 1 ? (
              <Button
                label={ordering ? 'Concluir ordem' : 'Mudar a ordem'}
                icon={ordering ? 'checkmark' : 'swap-vertical'}
                variant="ghost"
                fullWidth
                onPress={() => setOrdering((v) => !v)}
              />
            ) : null}
          </View>
        )}
      </ModalSheet>
      <ConfirmActionModal
        visible={toDelete !== null}
        title="Excluir forma de pagamento?"
        description={toDelete ? `"${toDelete.name}" deixa de aparecer ao lançar.` : ''}
        accountingEffect="Os lançamentos antigos continuam com o nome dela e nenhum saldo muda."
        confirmLabel="Excluir"
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};

const styles = StyleSheet.create({
  list: { gap: spacing[6], paddingBottom: spacing[6] },
  arrows: { flexDirection: 'row', gap: spacing[3] },
});
